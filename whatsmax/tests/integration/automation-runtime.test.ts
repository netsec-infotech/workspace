import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest"
import crypto from "node:crypto"
import type { Prisma } from "@prisma/client"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient } from "../helpers/http"
import { db, uniq } from "../helpers/db"
import { BASE_URL } from "../setup/env"
import { mintToken } from "@/lib/bearer"
import { getRedis } from "@/lib/redis"
import {
  triggerAutomationsForEvent,
  resumeAwaitingReplies,
  executeRun,
} from "@/modules/automation/services/engine"
import { pruneStaleAutomationRuns } from "@/scheduler/tasks/prune-stale-automation-runs"

/**
 * Automation RUNTIME path — event → run creation → resume — which the CRUD /
 * dry-run suite never touched. Ports the guarantees of AutomationEngine::
 * triggerForContact / resumeAwaitingReplies and AutomationTriggerListener:
 *
 *  - the inbound message body reaches the engine (keyword filter, context);
 *  - one in-flight run per (automation, contact);
 *  - each inbound message is evaluated once;
 *  - the reply that resumes an "Ask question" run does not restart the flow;
 *  - the v1 trigger and the public webhook go through the same guards.
 *
 * Every flow starts with a 1-day `wait`, so a run stays "in flight" (pending when
 * no worker is running, waiting when one is) for the whole suite and nothing is
 * ever sent to a channel.
 */

const ACTIVE = ["pending", "running", "waiting"]

let a: TestTenant
let b: TestTenant
let token: string
let messageSeq = 900_000_000 + Math.floor(Math.random() * 50_000_000)

const waitFlow = {
  nodes: [
    { id: "trigger-1", type: "trigger", config: {} },
    { id: "n1", type: "wait", config: { amount: 1, unit: "days" } },
    { id: "n2", type: "add_tag", config: { tag: "runtime-test" } },
  ],
  edges: [
    { from: "trigger-1", to: "n1" },
    { from: "n1", to: "n2" },
  ],
}

async function makeAutomation(
  tenant: TestTenant,
  data: {
    trigger_type: string
    status?: "active" | "draft" | "paused"
    trigger_config?: Record<string, unknown>
    trigger_token?: string
  }
) {
  return db.automation.create({
    data: {
      uuid: crypto.randomUUID(),
      workspace_id: tenant.workspaceId,
      name: uniq("rt-flow"),
      status: data.status ?? "active",
      trigger_type: data.trigger_type,
      trigger_config: (data.trigger_config ?? {}) as Prisma.InputJsonValue,
      trigger_token: data.trigger_token ?? null,
      nodes: waitFlow.nodes as unknown as Prisma.InputJsonValue,
      edges: waitFlow.edges as unknown as Prisma.InputJsonValue,
    },
  })
}

async function makeContact(tenant: TestTenant, email?: string) {
  return db.contact.create({
    data: {
      uuid: crypto.randomUUID(),
      workspace_id: tenant.workspaceId,
      first_name: "Runtime",
      last_name: "Contact",
      email: email ?? `${uniq("rt")}@example.com`,
    },
  })
}

function inbound(tenant: TestTenant, contactId: number, text: string, messageId = ++messageSeq) {
  // Exactly the payload src/modules/inbox/services/inbound-pipeline.ts used to emit
  // (body under `text`, channel under `channel`) — the engine must accept it.
  return triggerAutomationsForEvent("message.received", {
    workspace_id: tenant.workspaceId,
    contact_id: contactId,
    message_id: messageId,
    channel: "whatsapp",
    text,
  })
}

function runsOf(automationId: number) {
  return db.automationRun.findMany({ where: { automation_id: automationId }, orderBy: { id: "asc" } })
}

beforeAll(async () => {
  a = await createTenant("autort-a")
  b = await createTenant("autort-b")
  token = (await mintToken(a.userId, "rt", ["*"])).plainTextToken
}, 90_000)

// Each test owns its automations: park them afterwards so a later test's inbound
// message only ever reaches the automations that test created.
afterEach(async () => {
  if (!a || !b) return
  await db.automation.updateMany({
    where: { workspace_id: { in: [a.workspaceId, b.workspaceId] } },
    data: { status: "paused" },
  })
})

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    const rows = await db.automation.findMany({ where: { workspace_id: t.workspaceId }, select: { id: true } })
    const ids = rows.map((r) => r.id)
    if (ids.length) {
      await db.automationRunLog.deleteMany({ where: { run: { automation_id: { in: ids } } } })
      await db.automationRun.deleteMany({ where: { automation_id: { in: ids } } })
      await db.automation.deleteMany({ where: { id: { in: ids } } })
    }
    await db.personalAccessToken.deleteMany({ where: { tokenable_id: t.userId } })
  }
  await a?.destroy()
  await b?.destroy()
  await getRedis()
    .quit()
    .catch(() => {})
})

describe("inbound message → keyword automation", () => {
  it("starts exactly one run and carries the message body into the context", async () => {
    const automation = await makeAutomation(a, {
      trigger_type: "keyword",
      trigger_config: { keywords: ["hello"] },
    })
    const contact = await makeContact(a)

    const started = await inbound(a, contact.id, "Well HELLO there")
    expect(started).toHaveLength(1)

    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)
    expect(runs[0].contact_id).toBe(contact.id)
    expect(ACTIVE).toContain(runs[0].status)

    const context = runs[0].context as Record<string, unknown>
    expect(context.message_body).toBe("Well HELLO there")
    expect(context.message_channel).toBe("whatsapp")
    expect(context.message_id).toBeDefined()
  })

  it("does not fire when no keyword matches", async () => {
    const automation = await makeAutomation(a, {
      trigger_type: "keyword",
      trigger_config: { keywords: ["pricing", "quote"] },
    })
    const contact = await makeContact(a)

    expect(await inbound(a, contact.id, "just saying hi")).toHaveLength(0)
    expect(await runsOf(automation.id)).toHaveLength(0)

    expect(await inbound(a, contact.id, "can I get a QUOTE?")).toHaveLength(1)
    expect(await runsOf(automation.id)).toHaveLength(1)
  })

  it("keeps one run in flight per contact however many messages arrive", async () => {
    const automation = await makeAutomation(a, { trigger_type: "inbound_message" })
    const contact = await makeContact(a)
    const other = await makeContact(a)

    await inbound(a, contact.id, "one")
    await inbound(a, contact.id, "two")
    await inbound(a, contact.id, "three")
    expect((await runsOf(automation.id)).filter((r) => r.contact_id === contact.id)).toHaveLength(1)

    // A different contact is not blocked by the first one's run.
    await inbound(a, other.id, "one")
    expect((await runsOf(automation.id)).filter((r) => r.contact_id === other.id)).toHaveLength(1)

    // Once the run is finished the next message starts a fresh one.
    await db.automationRun.updateMany({
      where: { automation_id: automation.id, contact_id: contact.id },
      data: { status: "completed", completed_at: new Date() },
    })
    await inbound(a, contact.id, "four")
    expect((await runsOf(automation.id)).filter((r) => r.contact_id === contact.id)).toHaveLength(2)
  })

  it("evaluates each inbound message once (retried delivery)", async () => {
    const automation = await makeAutomation(a, { trigger_type: "inbound_message" })
    const contact = await makeContact(a)
    const messageId = ++messageSeq

    expect(await inbound(a, contact.id, "hi", messageId)).toHaveLength(1)
    // Take the in-flight guard out of the picture: only the per-message lock is left.
    await db.automationRun.updateMany({
      where: { automation_id: automation.id },
      data: { status: "cancelled" },
    })
    expect(await inbound(a, contact.id, "hi", messageId)).toHaveLength(0)
    expect(await runsOf(automation.id)).toHaveLength(1)
  })

  it("ignores draft and paused automations, other workspaces and outbound echoes", async () => {
    const draft = await makeAutomation(a, { trigger_type: "inbound_message", status: "draft" })
    const paused = await makeAutomation(a, { trigger_type: "inbound_message", status: "paused" })
    const foreign = await makeAutomation(b, { trigger_type: "inbound_message" })
    const contact = await makeContact(a)

    await inbound(a, contact.id, "hello")
    expect(await runsOf(draft.id)).toHaveLength(0)
    expect(await runsOf(paused.id)).toHaveLength(0)
    expect(await runsOf(foreign.id)).toHaveLength(0)

    const echo = await triggerAutomationsForEvent("message.received", {
      workspace_id: a.workspaceId,
      contact_id: contact.id,
      message_id: ++messageSeq,
      direction: "out",
      text: "hello",
    })
    expect(echo).toHaveLength(0)
  })

  it("fires automations stored with Laravel's dotted trigger_type", async () => {
    const automation = await makeAutomation(a, {
      trigger_type: "message.received",
      trigger_config: { keywords: ["legacy"] },
    })
    const contact = await makeContact(a)

    await inbound(a, contact.id, "a legacy row")
    expect(await runsOf(automation.id)).toHaveLength(1)
  })

  it("resolves the contact of a contact.created event from `id`", async () => {
    const automation = await makeAutomation(a, { trigger_type: "contact_created" })
    const contact = await makeContact(a)

    await triggerAutomationsForEvent("contact.created", {
      workspace_id: a.workspaceId,
      id: contact.id,
      name: "Runtime Contact",
    })
    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)
    expect(runs[0].contact_id).toBe(contact.id)
  })
})

describe("ask_question resume", () => {
  it("stores the reply, claims the run once and does not restart the automation", async () => {
    const automation = await db.automation.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: a.workspaceId,
        name: uniq("rt-ask"),
        status: "active",
        trigger_type: "inbound_message",
        trigger_config: {},
        nodes: [
          { id: "trigger-1", type: "trigger", config: {} },
          { id: "q1", type: "ask_question", config: { question: "Your email?", variable: "email" } },
          { id: "n2", type: "wait", config: { amount: 1, unit: "days" } },
        ] as unknown as Prisma.InputJsonValue,
        edges: [
          { from: "trigger-1", to: "q1" },
          { from: "q1", to: "n2" },
        ] as unknown as Prisma.InputJsonValue,
      },
    })
    const contact = await makeContact(a)

    // A run parked on the question, exactly as executeAskQuestion leaves it.
    const parked = await db.automationRun.create({
      data: {
        automation_id: automation.id,
        contact_id: contact.id,
        status: "waiting",
        current_node_id: "q1",
        resume_node_id: "n2",
        context: { message_body: "start", _awaiting_reply: true, _reply_var: "email" },
        started_at: new Date(),
      },
    })

    const started = await inbound(a, contact.id, "me@example.com")
    expect(started, "the answering message must not start a second run").toHaveLength(0)

    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)

    const run = runs[0]
    expect(run.id).toBe(parked.id)
    const context = run.context as Record<string, unknown>
    expect(context.email).toBe("me@example.com")
    expect(context._awaiting_reply).toBeUndefined()
    expect(context._reply_var).toBeUndefined()

    // Already claimed: a second delivery of the reply resumes nothing.
    expect(await resumeAwaitingReplies(a.workspaceId, contact.id, "again")).toEqual([])
    const after = await db.automationRun.findUnique({ where: { id: parked.id } })
    expect((after!.context as Record<string, unknown>).email).toBe("me@example.com")
  })

  it("leaves plain wait/delay runs alone", async () => {
    const automation = await makeAutomation(a, { trigger_type: "webhook" })
    const contact = await makeContact(a)
    const waiting = await db.automationRun.create({
      data: {
        automation_id: automation.id,
        contact_id: contact.id,
        status: "waiting",
        resume_node_id: "n2",
        context: { foo: "bar" },
      },
    })

    expect(await resumeAwaitingReplies(a.workspaceId, contact.id, "hello")).toEqual([])
    const row = await db.automationRun.findUnique({ where: { id: waiting.id } })
    expect(row!.status).toBe("waiting")
  })

  it("does not resume another workspace's run", async () => {
    const automation = await makeAutomation(b, { trigger_type: "inbound_message" })
    const contact = await makeContact(a)
    const parked = await db.automationRun.create({
      data: {
        automation_id: automation.id,
        contact_id: contact.id,
        status: "waiting",
        context: { _awaiting_reply: true, _reply_var: "answer" },
      },
    })
    expect(await resumeAwaitingReplies(a.workspaceId, contact.id, "hi")).toEqual([])
    const row = await db.automationRun.findUnique({ where: { id: parked.id } })
    expect(row!.status).toBe("waiting")
  })
})

describe("assign_agent node → conversation activity trail", () => {
  // Conversation::updated hook (Shared/Models/Conversation.php) logs assignment
  // and handover changes whoever made them; for a queued automation run
  // auth()->user() is null, so the rows are system-attributed.
  it("writes assigned + handover rows with a null actor and the automation in meta", async () => {
    const automation = await db.automation.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: a.workspaceId,
        name: uniq("rt-assign"),
        status: "active",
        trigger_type: "inbound_message",
        trigger_config: {},
        nodes: [
          { id: "trigger-1", type: "trigger", config: {} },
          { id: "n1", type: "assign_agent", config: { user_id: a.userId } },
          { id: "n2", type: "wait", config: { amount: 1, unit: "days" } },
        ] as unknown as Prisma.InputJsonValue,
        edges: [
          { from: "trigger-1", to: "n1" },
          { from: "n1", to: "n2" },
        ] as unknown as Prisma.InputJsonValue,
      },
    })
    const contact = await makeContact(a)
    const conversation = await db.conversation.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: a.workspaceId,
        contact_id: contact.id,
        status: "open",
        last_message_at: new Date(),
      },
    })
    const run = await db.automationRun.create({
      data: {
        automation_id: automation.id,
        contact_id: contact.id,
        status: "pending",
        context: {},
        started_at: new Date(),
      },
    })

    try {
      // Walk the run in-process (what the worker's "execute" job does).
      await executeRun(run.id)

      const after = await db.conversation.findUnique({ where: { id: conversation.id } })
      expect(after!.assigned_user_id).toBe(a.userId)
      expect(after!.assigned_to).toBe("human")

      const activities = await db.conversationActivity.findMany({
        where: { conversation_id: conversation.id },
        orderBy: { id: "asc" },
      })
      const types = activities.map((r) => r.type)
      expect(types).toContain("assigned")
      expect(types).toContain("handover")
      expect(types, "status did not change, so no status_changed row").not.toContain("status_changed")

      const assigned = activities.find((r) => r.type === "assigned")!
      expect(assigned.workspace_id).toBe(a.workspaceId)
      expect(assigned.user_id, "automation runs have no acting user").toBeNull()
      const user = await db.user.findUnique({ where: { id: a.userId }, select: { name: true } })
      expect(assigned.meta).toMatchObject({
        from_id: null,
        from_name: null,
        to_id: a.userId,
        to_name: user!.name,
        source: "automation",
        automation_id: automation.id,
        automation_name: automation.name,
      })

      const handover = activities.find((r) => r.type === "handover")!
      expect(handover.user_id).toBeNull()
      // The conversation was bot-handled before the node ran, so `from` is "bot".
      expect(handover.meta).toMatchObject({ from: "bot", to: "human", source: "automation" })

      // Nothing leaks into the other tenant.
      expect(await db.conversationActivity.count({ where: { workspace_id: b.workspaceId } })).toBe(0)
    } finally {
      // The node also raises `conversation_assigned` for the assignee.
      await db.notification.deleteMany({ where: { notifiable_id: a.userId } })
    }
  })
})

describe("POST /api/v1/automations/{id}/trigger", () => {
  it("422s on a draft automation and creates no run", async () => {
    const draft = await makeAutomation(a, { trigger_type: "webhook", status: "draft" })
    const contact = await makeContact(a)

    const res = await new BearerClient(token).post<{ message: string }>(
      `/api/v1/automations/${draft.id}/trigger`,
      { contact_id: contact.id }
    )
    expect(res.status, res.text).toBe(422)
    expect(res.body.message).toMatch(/not active/i)
    expect(await runsOf(draft.id)).toHaveLength(0)
  })

  it("starts one run with source=api, then 422s while it is in flight", async () => {
    const automation = await makeAutomation(a, { trigger_type: "webhook" })
    const contact = await makeContact(a)
    const client = new BearerClient(token)

    const first = await client.post<{ run_id: number; status: string; contact_id: number }>(
      `/api/v1/automations/${automation.id}/trigger`,
      { contact_id: contact.id }
    )
    expect(first.status, first.text).toBe(201)
    expect(first.body.status).toBe("pending")
    expect(first.body.contact_id).toBe(contact.id)

    const run = await db.automationRun.findUnique({ where: { id: first.body.run_id } })
    expect((run!.context as Record<string, unknown>).source).toBe("api")

    const second = await client.post(`/api/v1/automations/${automation.id}/trigger`, {
      contact_id: contact.id,
    })
    expect(second.status, second.text).toBe(422)
    expect(await runsOf(automation.id)).toHaveLength(1)
  })

  it("404s for another workspace's automation or contact", async () => {
    const foreign = await makeAutomation(b, { trigger_type: "webhook" })
    const mine = await makeAutomation(a, { trigger_type: "webhook" })
    const contact = await makeContact(a)
    const foreignContact = await makeContact(b)
    const client = new BearerClient(token)

    const r1 = await client.post(`/api/v1/automations/${foreign.id}/trigger`, { contact_id: contact.id })
    expect(r1.status).toBe(404)
    const r2 = await client.post(`/api/v1/automations/${mine.id}/trigger`, {
      contact_id: foreignContact.id,
    })
    expect(r2.status).toBe(404)
    expect(await runsOf(foreign.id)).toHaveLength(0)
    expect(await runsOf(mine.id)).toHaveLength(0)
  })
})

describe("POST /api/webhooks/automation/{token}", () => {
  const hook = (tokenValue: string, init: RequestInit, query = "") =>
    fetch(new URL(`/api/webhooks/automation/${tokenValue}${query}`, BASE_URL), { method: "POST", ...init })

  it("accepts JSON and starts a contactless run carrying the payload", async () => {
    const tokenValue = crypto.randomBytes(24).toString("hex")
    const automation = await makeAutomation(a, { trigger_type: "webhook", trigger_token: tokenValue })

    const res = await hook(tokenValue, {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ order: { id: 7 }, note: "hi" }),
    })
    expect(res.status).toBe(202)

    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)
    expect(runs[0].contact_id).toBeNull()
    const payload = (runs[0].context as { payload: Record<string, unknown> }).payload
    expect(payload.note).toBe("hi")
    expect(payload.order).toEqual({ id: 7 })
  })

  it("accepts form-encoded bodies and query input, and matches the contact by email", async () => {
    const tokenValue = crypto.randomBytes(24).toString("hex")
    const automation = await makeAutomation(a, { trigger_type: "webhook", trigger_token: tokenValue })
    const email = `${uniq("hook")}@example.com`
    const contact = await makeContact(a, email)

    const res = await hook(
      tokenValue,
      {
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email, plan: "pro" }).toString(),
      },
      "?source=landing"
    )
    expect(res.status).toBe(202)

    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)
    expect(runs[0].contact_id).toBe(contact.id)
    const payload = (runs[0].context as { payload: Record<string, unknown> }).payload
    expect(payload).toMatchObject({ email, plan: "pro", source: "landing" })
  })

  it("never matches a contact from another workspace", async () => {
    const tokenValue = crypto.randomBytes(24).toString("hex")
    const automation = await makeAutomation(a, { trigger_type: "webhook", trigger_token: tokenValue })
    const email = `${uniq("hook-b")}@example.com`
    await makeContact(b, email)

    const res = await hook(tokenValue, {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    })
    expect(res.status).toBe(202)
    const runs = await runsOf(automation.id)
    expect(runs).toHaveLength(1)
    expect(runs[0].contact_id).toBeNull()
  })

  it("starts nothing when the automation's trigger is not the webhook trigger", async () => {
    const tokenValue = crypto.randomBytes(24).toString("hex")
    const automation = await makeAutomation(a, {
      trigger_type: "inbound_message",
      trigger_token: tokenValue,
    })
    const res = await hook(tokenValue, {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ a: 1 }),
    })
    expect(res.status).toBe(202)
    expect(await runsOf(automation.id)).toHaveLength(0)
  })

  it("404s for an unknown token or an inactive automation", async () => {
    const tokenValue = crypto.randomBytes(24).toString("hex")
    const paused = await makeAutomation(a, {
      trigger_type: "webhook",
      trigger_token: tokenValue,
      status: "paused",
    })
    const init = { headers: { "content-type": "application/json" }, body: "{}" }

    expect((await hook(crypto.randomBytes(24).toString("hex"), init)).status).toBe(404)
    expect((await hook(tokenValue, init)).status).toBe(404)
    expect(await runsOf(paused.id)).toHaveLength(0)
  })
})

describe("builder “Generate with AI”", () => {
  it("never overwrites the saved automation unless persist is requested", async () => {
    const automation = await makeAutomation(a, { trigger_type: "webhook" })

    // Whether or not an LLM provider is configured for this workspace (200 with
    // a graph, or 422 with a reason), persist:false must leave the row untouched.
    const res = await a.client.post(`/api/app/automations/${automation.uuid}/generate`, {
      prompt: "Welcome new contacts and tag them as leads",
      persist: false,
    })
    expect([200, 422], res.text).toContain(res.status)

    const row = await db.automation.findUnique({ where: { id: automation.id } })
    expect(row!.name).toBe(automation.name)
    expect(row!.trigger_type).toBe("webhook")
    expect(row!.nodes).toEqual(waitFlow.nodes)
    expect(row!.edges).toEqual(waitFlow.edges)
  })
})

describe("automation-prune-stale-runs", () => {
  it("cancels ask-question runs waiting > 30 days and nothing else", async () => {
    const automation = await makeAutomation(a, { trigger_type: "inbound_message" })
    const old = new Date(Date.now() - 31 * 86_400_000)
    const mk = (context: Record<string, unknown>, updatedAt: Date, contactId: number) =>
      db.automationRun.create({
        data: {
          automation_id: automation.id,
          contact_id: contactId,
          status: "waiting",
          context: context as Prisma.InputJsonValue,
          updated_at: updatedAt,
        },
      })

    const c1 = await makeContact(a)
    const c2 = await makeContact(a)
    const c3 = await makeContact(a)
    const stale = await mk({ _awaiting_reply: true, _reply_var: "answer" }, old, c1.id)
    const delay = await mk({ foo: 1 }, old, c2.id)
    const fresh = await mk({ _awaiting_reply: true }, new Date(), c3.id)

    expect(await pruneStaleAutomationRuns()).toBeGreaterThanOrEqual(1)

    const rows = await db.automationRun.findMany({ where: { id: { in: [stale.id, delay.id, fresh.id] } } })
    const byId = new Map(rows.map((r) => [r.id, r]))
    expect(byId.get(stale.id)!.status).toBe("cancelled")
    expect(byId.get(stale.id)!.error).toBe("No reply within 30 days.")
    expect(byId.get(stale.id)!.completed_at).not.toBeNull()
    expect(byId.get(delay.id)!.status).toBe("waiting")
    expect(byId.get(fresh.id)!.status).toBe("waiting")
  })
})
