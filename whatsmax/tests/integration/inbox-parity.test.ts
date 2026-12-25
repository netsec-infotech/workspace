import { describe, it, expect, beforeAll, afterAll } from "vitest"
import crypto from "node:crypto"
import bcrypt from "bcryptjs"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient, Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"
import { mintToken } from "@/lib/bearer"
import { encryptJson } from "@/lib/crypto"
import { processMetaPayload } from "@/modules/inbox/services/meta-inbound"

/**
 * Inbox parity fixes — media proxy, activity trail, newest-first thread paging,
 * assignment semantics + notifications, plan limits, duplicate-on-update 422s,
 * typing isolation, broadcasting auth (session + bearer + presence) and the
 * Meta (Messenger/Instagram) webhook. Real tenants, real login, no mocks.
 */

let a: TestTenant
let b: TestTenant
/** Second member of tenant A (single-word name → @mentionable). */
let mateId: number
let mateName: string
let accountId: number
let contactId: number
let convoUuid: string
let convoId: number

async function makeChannelAccount(t: TestTenant, name: string): Promise<number> {
  const res = await t.client.post<{ id: number }>("/api/app/channel-accounts", {
    channel: "whatsapp",
    display_name: name,
    phone_number_id: `pn_${uniq("x")}`,
    business_account_id: `waba_${uniq("y")}`,
    access_token: "EAA-fake-token-for-tests",
  })
  if (res.status !== 201) throw new Error(`channel account create failed: ${res.status} ${res.text}`)
  return res.body.id
}

async function openWindow(conversationId: number) {
  await db.message.create({
    data: {
      conversation_id: conversationId,
      direction: "in",
      channel: "whatsapp",
      type: "text",
      body: "customer says hi",
      status: "delivered",
      sent_at: new Date(),
    },
  })
  await db.conversation.update({
    where: { id: conversationId },
    data: { last_inbound_at: new Date(), last_message_at: new Date() },
  })
}

beforeAll(async () => {
  a = await createTenant("inboxp-a")
  b = await createTenant("inboxp-b")

  mateName = `Mate${uniq("m").replace(/[^a-z0-9]/gi, "")}`.slice(0, 30)
  const mate = await db.user.create({
    data: {
      name: mateName,
      email: `${uniq("mate")}@whatsmax.test`,
      password: await bcrypt.hash("Test-Passw0rd!", 10),
      role: "client",
      client_role: "agent",
      status: "active",
      email_verified_at: new Date(),
      workspace_id: a.workspaceId,
    },
  })
  mateId = mate.id
  await db.workspaceUser.create({
    data: { workspace_id: a.workspaceId, user_id: mateId, role: "agent" },
  })

  accountId = await makeChannelAccount(a, "Parity WA Line")
  const contact = await a.client.post<{ id: number }>("/api/app/contacts", {
    phone_e164: "+15557770101",
    first_name: "Parity",
    last_name: "Tester",
  })
  contactId = contact.body.id

  const started = await a.client.post<{ uuid: string; id: number }>("/api/app/inbox/start", {
    contact_id: contactId,
    channel_account_id: accountId,
  })
  if (started.status !== 201) throw new Error(`start failed: ${started.status} ${started.text}`)
  convoUuid = started.body.uuid
  convoId = (await db.conversation.findFirstOrThrow({ where: { uuid: convoUuid } })).id
}, 120_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    const convos = await db.conversation.findMany({
      where: { workspace_id: t.workspaceId },
      select: { id: true },
    })
    const ids = convos.map((c) => c.id)
    if (ids.length) {
      await db.conversationActivity.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.inboxLabelConversation.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.internalNote.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.message.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.conversation.deleteMany({ where: { id: { in: ids } } })
    }
    await db.inboxCannedReply.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.usageMeter.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.channelAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.notification.deleteMany({ where: { notifiable_id: t.userId } })
  }
  if (mateId) {
    await db.notification.deleteMany({ where: { notifiable_id: mateId } })
    await db.notificationPreference.deleteMany({ where: { user_id: mateId } })
    await db.workspaceUser.deleteMany({ where: { user_id: mateId } })
    await db.user.deleteMany({ where: { id: mateId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("thread paging (newest first)", () => {
  let firstId = 0
  let lastId = 0

  beforeAll(async () => {
    const rows = []
    for (let i = 0; i < 60; i++) {
      rows.push({
        conversation_id: convoId,
        direction: i % 2 ? "out" : "in",
        channel: "whatsapp",
        type: "text",
        body: `msg ${i}`,
        status: "delivered",
        sent_at: new Date(Date.now() - (60 - i) * 1000),
      })
    }
    await db.message.createMany({ data: rows as never })
    const all = await db.message.findMany({
      where: { conversation_id: convoId },
      orderBy: { id: "asc" },
      select: { id: true },
    })
    firstId = all[0].id
    lastId = all[all.length - 1].id
  })

  it("opens on the NEWEST page, oldest → newest, and flags more above", async () => {
    const res = await a.client.get<{
      messages: { id: number }[]
      hasMoreMessages: boolean
    }>(`/api/app/inbox/${convoUuid}`)
    expect(res.status, res.text).toBe(200)
    const ids = res.body.messages.map((m) => m.id)
    expect(ids.length).toBe(50)
    expect(ids[ids.length - 1]).toBe(lastId)
    expect(ids).toEqual([...ids].sort((x, y) => x - y))
    expect(ids).not.toContain(firstId)
    expect(res.body.hasMoreMessages).toBe(true)
  })

  it("loads the older page with ?before and reports when the top is reached", async () => {
    const newest = await a.client.get<{ messages: { id: number }[] }>(`/api/app/inbox/${convoUuid}`)
    const oldestLoaded = newest.body.messages[0].id
    const older = await a.client.get<{ data: { id: number }[]; has_more: boolean }>(
      `/api/app/inbox/${convoUuid}/messages?before=${oldestLoaded}`
    )
    expect(older.status, older.text).toBe(200)
    expect(older.body.data.every((m) => m.id < oldestLoaded)).toBe(true)
    expect(older.body.data[0].id).toBe(firstId)
    expect(older.body.has_more).toBe(false)
  })

  it("returns only newer rows with ?after (polling fallback)", async () => {
    const res = await a.client.get<{ data: { id: number }[] }>(
      `/api/app/inbox/${convoUuid}/messages?after=${lastId - 3}`
    )
    expect(res.status).toBe(200)
    expect(res.body.data.map((m) => m.id)).toEqual([lastId - 2, lastId - 1, lastId])
  })

  it("is workspace-scoped", async () => {
    const res = await b.client.get(`/api/app/inbox/${convoUuid}/messages`)
    expect(res.status).toBe(404)
  })
})

describe("inbound media proxy", () => {
  it("redirects to a cached remote preview_url", async () => {
    const msg = await db.message.create({
      data: {
        conversation_id: convoId,
        direction: "in",
        channel: "whatsapp",
        type: "image",
        body: "(media)",
        status: "delivered",
        sent_at: new Date(),
        payload: { image: { id: "wamid-media-1", mime_type: "image/jpeg" }, preview_url: "https://cdn.example.com/x.jpg" },
      },
    })
    const res = await a.client.raw(`/api/app/inbox/${convoUuid}/messages/${msg.id}/media`)
    expect(res.status).toBe(302)
    expect(res.headers.get("location")).toBe("https://cdn.example.com/x.jpg")
  })

  it("does not 500 when the raw media id cannot be fetched from Meta", async () => {
    const msg = await db.message.create({
      data: {
        conversation_id: convoId,
        direction: "in",
        channel: "whatsapp",
        type: "image",
        body: "(media)",
        status: "delivered",
        sent_at: new Date(),
        payload: { image: { id: "wamid-media-2", mime_type: "image/jpeg" } },
      },
    })
    const res = await a.client.get(`/api/app/inbox/${convoUuid}/messages/${msg.id}/media`)
    expect([502, 503]).toContain(res.status)
  })

  it("404s for a text message and for another tenant", async () => {
    const text = await db.message.findFirstOrThrow({ where: { conversation_id: convoId, type: "text" } })
    expect((await a.client.get(`/api/app/inbox/${convoUuid}/messages/${text.id}/media`)).status).toBe(404)
    expect((await b.client.get(`/api/app/inbox/${convoUuid}/messages/${text.id}/media`)).status).toBe(404)
  })
})

describe("assignment semantics + notifications", () => {
  it("assigning does NOT flip the conversation into human mode", async () => {
    await db.conversation.update({ where: { id: convoId }, data: { assigned_to: "bot", assigned_user_id: null } })
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/assign`, { user_id: mateId })
    expect(res.status, res.text).toBe(200)
    const row = await db.conversation.findUniqueOrThrow({ where: { id: convoId } })
    expect(row.assigned_user_id).toBe(mateId)
    expect(row.assigned_to).toBe("bot")
  })

  it("notifies the assignee (conversation_assigned) with a link to the thread", async () => {
    const n = await db.notification.findFirst({
      where: { notifiable_id: mateId, type: "conversation_assigned" },
      orderBy: { created_at: "desc" },
    })
    expect(n).toBeTruthy()
    expect((n!.data as { url?: string }).url).toBe(`/app/inbox/${convoUuid}`)
  })

  it("unassigning keeps the bot/human mode untouched too", async () => {
    await a.client.post(`/api/app/inbox/${convoUuid}/assign`, { user_id: null })
    const row = await db.conversation.findUniqueOrThrow({ where: { id: convoId } })
    expect(row.assigned_user_id).toBeNull()
    expect(row.assigned_to).toBe("bot")
  })

  it("manual take-over notifies the team and never overwrites handover_at", async () => {
    const first = new Date(Date.now() - 3_600_000)
    await db.conversation.update({ where: { id: convoId }, data: { handover_at: first, assigned_to: "bot" } })
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/handover`, { mode: "human" })
    expect(res.status).toBe(200)
    const row = await db.conversation.findUniqueOrThrow({ where: { id: convoId } })
    expect(row.assigned_to).toBe("human")
    expect(row.handover_at?.getTime()).toBe(first.getTime())
    const n = await db.notification.findFirst({
      where: { notifiable_id: mateId, type: "handover" },
      orderBy: { created_at: "desc" },
    })
    expect(n).toBeTruthy()
  })

  it("@mention in a note matches the exact name and notifies (db) the mentioned member", async () => {
    const res = await a.client.post<{ mentioned_user_ids: number[] }>(`/api/app/inbox/${convoUuid}/notes`, {
      body: `ping @${mateName} please look`,
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.mentioned_user_ids).toEqual([mateId])
    const n = await db.notification.findFirst({
      where: { notifiable_id: mateId, type: "mention" },
      orderBy: { created_at: "desc" },
    })
    expect(n).toBeTruthy()
    expect((n!.data as { url?: string }).url).toBe(`/app/inbox/${convoUuid}`)
  })

  it("a partial name is not a mention", async () => {
    const res = await a.client.post<{ mentioned_user_ids: number[] }>(`/api/app/inbox/${convoUuid}/notes`, {
      body: `@${mateName.slice(0, 3)} hi`,
    })
    expect(res.status).toBe(201)
    expect(res.body.mentioned_user_ids).toEqual([])
  })
})

describe("activity trail", () => {
  it("records created / assigned / unassigned / handover / status / label events", async () => {
    const label = await a.client.post<{ id: number; name: string }>("/api/app/labels", {
      name: `act-${uniq("l").slice(0, 20)}`,
      color: "#22c55e",
    })
    await a.client.post(`/api/app/inbox/${convoUuid}/labels`, { label_id: label.body.id })
    await a.client.delete(`/api/app/inbox/${convoUuid}/labels/${label.body.id}`)
    await a.client.post(`/api/app/inbox/${convoUuid}/status`, { status: "pending" })

    const res = await a.client.get<
      { type: string; user: { id: number; name: string } | null; meta: Record<string, unknown> | null }[]
    >(`/api/app/inbox/${convoUuid}/activities`)
    expect(res.status, res.text).toBe(200)
    const types = res.body.map((x) => x.type)
    for (const t of ["created", "assigned", "unassigned", "handover", "status_changed", "label_added", "label_removed"]) {
      expect(types, `missing ${t}`).toContain(t)
    }
    // Newest first.
    expect(types[0]).toBe("status_changed")
    expect(res.body[0].meta).toMatchObject({ from: "open", to: "pending" })
    const assigned = res.body.find((x) => x.type === "assigned")!
    expect(assigned.meta).toMatchObject({ to_id: mateId, to_name: mateName })
    expect(assigned.user?.id).toBe(a.userId)
    const created = res.body.find((x) => x.type === "created")!
    expect(created.user?.id).toBe(a.userId)
  })

  it("is workspace-scoped", async () => {
    expect((await b.client.get(`/api/app/inbox/${convoUuid}/activities`)).status).toBe(404)
  })
})

describe("plan limit on agent sends", () => {
  let planId: number
  let subId: number

  beforeAll(async () => {
    const plan = await db.plan.create({
      data: {
        name: "Inbox limit plan",
        slug: `inbox-limit-${uniq("p")}`,
        price_cents: 0,
        currency_code: "USD",
        limits: { whatsapp_messages_per_month: 1 },
      },
    })
    planId = plan.id
    const sub = await db.subscription.create({
      data: { user_id: a.userId, plan_id: planId, status: "active", gateway: "manual", starts_at: new Date() },
    })
    subId = sub.id
    const period = new Date().getUTCFullYear() * 100 + (new Date().getUTCMonth() + 1)
    await db.usageMeter.upsert({
      where: { workspace_id_metric_period: { workspace_id: a.workspaceId, metric: "whatsapp_messages", period } },
      create: { workspace_id: a.workspaceId, metric: "whatsapp_messages", period, value: 1 },
      update: { value: 1 },
    })
    await openWindow(convoId)
  })

  afterAll(async () => {
    await db.subscription.deleteMany({ where: { id: subId } })
    await db.plan.deleteMany({ where: { id: planId } })
  })

  it("reply and share-product answer 402 {upgrade_required} once the meter is exhausted", async () => {
    const reply = await a.client.post<{ upgrade_required?: boolean; key?: string }>(
      `/api/app/inbox/${convoUuid}/reply`,
      { body: "over the limit", type: "text" }
    )
    expect(reply.status, reply.text).toBe(402)
    expect(reply.body.upgrade_required).toBe(true)
    expect(reply.body.key).toBe("whatsapp_messages_per_month")

    const share = await a.client.post(`/api/app/inbox/${convoUuid}/share-product`, { product_id: 1 })
    expect(share.status).toBe(402)
  })
})

describe("labels / canned replies", () => {
  it("duplicate label name on UPDATE is a 422, not a 500", async () => {
    const n1 = `dup-${uniq("a").slice(0, 20)}`
    const n2 = `dup-${uniq("b").slice(0, 20)}`
    const l1 = await a.client.post<{ id: number }>("/api/app/labels", { name: n1, color: "#111111" })
    const l2 = await a.client.post<{ id: number }>("/api/app/labels", { name: n2, color: "#222222" })
    const res = await a.client.put<{ errors?: { name?: string[] } }>(`/api/app/labels/${l2.body.id}`, {
      name: n1,
      color: "#222222",
    })
    expect(res.status, res.text).toBe(422)
    expect(res.body.errors?.name).toBeTruthy()
    // Renaming to itself is fine.
    expect((await a.client.put(`/api/app/labels/${l1.body.id}`, { name: n1, color: "#333333" })).status).toBe(200)
  })

  it("duplicate canned-reply shortcut on UPDATE is a 422", async () => {
    const s1 = `s${uniq("c").replace(/[^a-z0-9]/gi, "").slice(0, 12)}`
    const s2 = `s${uniq("d").replace(/[^a-z0-9]/gi, "").slice(0, 12)}`
    await a.client.post("/api/app/canned-replies", { shortcut: s1, body: "one" })
    const r2 = await a.client.post<{ id: number }>("/api/app/canned-replies", { shortcut: s2, body: "two" })
    const res = await a.client.put(`/api/app/canned-replies/${r2.body.id}`, { shortcut: s1, body: "two" })
    expect(res.status, res.text).toBe(422)
  })
})

describe("typing isolation", () => {
  it("another tenant cannot push typing into the conversation", async () => {
    const res = await b.client.post(`/api/app/inbox/${convoUuid}/typing`, { is_typing: true })
    expect(res.status).toBe(404)
  })
})

describe("broadcasting auth", () => {
  const form = (channel: string, socket = "1234.5678") =>
    new URLSearchParams({ socket_id: socket, channel_name: channel }).toString()
  const post = (client: Client, channel: string, path = "/api/broadcasting/auth") =>
    client.request(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form(channel),
    })
  /** Allowed = signed (200) or "realtime not configured" (503) — never 403/401. */
  const allowed = [200, 503]

  it("requires authentication", async () => {
    const res = await post(new Client(), `private-workspace.${a.workspaceId}`)
    expect(res.status).toBe(401)
  })

  it("session: own workspace + own conversation (uuid or numeric id) + presence are allowed", async () => {
    expect(allowed).toContain((await post(a.client, `private-workspace.${a.workspaceId}`)).status)
    expect(allowed).toContain((await post(a.client, `private-conversation.${convoUuid}`)).status)
    expect(allowed).toContain((await post(a.client, `private-conversation.${convoId}`)).status)
    expect(allowed).toContain((await post(a.client, `presence-conversation.${convoUuid}`)).status)
    expect(allowed).toContain((await post(a.client, `presence-presence-conversation.${convoId}`)).status)
    expect(allowed).toContain((await post(a.client, `private-user.${a.userId}`)).status)
    expect(allowed).toContain((await post(a.client, `private-App.Models.User.${a.userId}`)).status)
  })

  it("session: foreign workspace / conversation / user are forbidden; unknown channels are 400", async () => {
    expect((await post(b.client, `private-workspace.${a.workspaceId}`)).status).toBe(403)
    expect((await post(b.client, `private-conversation.${convoUuid}`)).status).toBe(403)
    expect((await post(b.client, `private-conversation.${convoId}`)).status).toBe(403)
    expect((await post(b.client, `presence-conversation.${convoId}`)).status).toBe(403)
    expect((await post(b.client, `private-user.${a.userId}`)).status).toBe(403)
    expect((await post(a.client, "private-something-else")).status).toBe(400)
  })

  it("bearer (mobile app): Laravel channel names at /broadcasting/auth", async () => {
    const token = (await mintToken(a.userId, "rt", ["*"])).plainTextToken
    const bearer = new BearerClient(token)
    const send = (channel: string, path: string) =>
      bearer.request(path, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form(channel),
      })
    expect(allowed).toContain((await send(`private-workspace.${a.workspaceId}`, "/broadcasting/auth")).status)
    expect(allowed).toContain((await send(`private-conversation.${convoId}`, "/broadcasting/auth")).status)
    expect(allowed).toContain((await send(`private-conversation.${convoId}`, "/api/broadcasting/auth")).status)
    expect((await send(`private-workspace.${b.workspaceId}`, "/broadcasting/auth")).status).toBe(403)
    expect((await new BearerClient("999999|nope").request("/broadcasting/auth", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form(`private-workspace.${a.workspaceId}`),
    })).status).toBe(401)
  })
})

describe("Meta (Messenger / Instagram) webhook", () => {
  const anon = new Client()
  const verifyToken = `vt-${uniq("meta")}`
  const appSecret = `secret-${uniq("s")}`
  let previous: { id: number; credentials: string | null; enabled: boolean } | null = null
  let createdRowId: number | null = null

  beforeAll(async () => {
    const row = await db.integrationConfig.findFirst({ where: { provider: "meta_app", mode: "live" } })
    const credentials = encryptJson({ app_id: "123", app_secret: appSecret, verify_token: verifyToken })
    if (row) {
      previous = { id: row.id, credentials: row.credentials, enabled: row.enabled }
      await db.integrationConfig.update({ where: { id: row.id }, data: { credentials, enabled: true } })
    } else {
      const created = await db.integrationConfig.create({
        data: { provider: "meta_app", label: "Meta App", mode: "live", enabled: true, credentials },
      })
      createdRowId = created.id
    }
  })

  afterAll(async () => {
    if (previous) {
      await db.integrationConfig.update({
        where: { id: previous.id },
        data: { credentials: previous.credentials, enabled: previous.enabled },
      })
    } else if (createdRowId) {
      await db.integrationConfig.delete({ where: { id: createdRowId } })
    }
  })

  it("completes the verification handshake only for the configured token", async () => {
    const ok = await anon.request(
      `/api/webhooks/meta/${verifyToken}?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=meta-123`
    )
    expect(ok.status, ok.text).toBe(200)
    expect(ok.text).toBe("meta-123")
    const bad = await anon.request(
      `/api/webhooks/meta/${verifyToken}?hub.mode=subscribe&hub.verify_token=other&hub.challenge=meta-123`
    )
    expect(bad.status).toBe(403)
    expect(bad.text).not.toContain("meta-123")
  })

  it("verifies X-Hub-Signature-256 against the app secret", async () => {
    const body = JSON.stringify({ object: "page", entry: [] })
    const bad = await anon.request(`/api/webhooks/meta/${verifyToken}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=deadbeef" },
      body,
    })
    expect(bad.status).toBe(401)
    const wrongToken = await anon.request(`/api/webhooks/meta/not-the-token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    })
    expect(wrongToken.status).toBe(403)
    const good = await anon.request(`/api/webhooks/meta/${verifyToken}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hub-signature-256":
          "sha256=" + crypto.createHmac("sha256", appSecret).update(body, "utf8").digest("hex"),
      },
      body,
    })
    expect(good.status, good.text).toBe(200)
  })

  it("persists a Messenger message once, dedupes the mid, targets the new-message notification", async () => {
    const pageId = `page_${uniq("pg")}`.slice(0, 40)
    const account = await db.channelAccount.create({
      data: {
        workspace_id: a.workspaceId,
        channel: "messenger",
        display_name: "Test Page",
        status: "active",
        credentials: encryptJson({ access_token: "fake", page_access_token: "fake" }),
        meta_json: { page_id: pageId },
      },
    })
    const psid = `psid_${uniq("u")}`
    const mid = `mid_${uniq("m")}`
    const payload = {
      object: "page",
      entry: [
        {
          id: pageId,
          messaging: [
            { sender: { id: psid }, recipient: { id: pageId }, message: { mid, text: "hello from messenger" } },
          ],
        },
      ],
    }

    const first = await processMetaPayload(payload)
    expect(first.processed).toBe(1)
    const second = await processMetaPayload(payload)
    expect(second.processed).toBe(0)

    const messages = await db.message.findMany({ where: { provider_message_id: mid } })
    expect(messages.length).toBe(1)
    expect(messages[0].direction).toBe("in")
    expect(messages[0].channel).toBe("messenger")

    const convo = await db.conversation.findUniqueOrThrow({ where: { id: messages[0].conversation_id } })
    expect(convo.workspace_id).toBe(a.workspaceId)
    expect(convo.external_thread_id).toBe(psid)
    // `created` activity for a contact-started thread has no actor.
    const created = await db.conversationActivity.findFirst({
      where: { conversation_id: convo.id, type: "created" },
    })
    expect(created).toBeTruthy()
    expect(created!.user_id).toBeNull()

    // Unassigned → every member (owner + mate) gets new_message.
    const before = await db.notification.count({
      where: { type: "new_message", notifiable_id: { in: [a.userId, mateId] }, data: { path: "$.conversation_uuid", equals: convo.uuid } },
    })
    expect(before).toBe(2)

    // Assign to the mate, then a second inbound → only the assignee.
    await db.conversation.update({ where: { id: convo.id }, data: { assigned_user_id: mateId } })
    const mid2 = `mid_${uniq("m2")}`
    await processMetaPayload({
      object: "page",
      entry: [
        {
          id: pageId,
          messaging: [{ sender: { id: psid }, recipient: { id: pageId }, message: { mid: mid2, text: "second" } }],
        },
      ],
    })
    const ownerCount = await db.notification.count({
      where: { type: "new_message", notifiable_id: a.userId, data: { path: "$.conversation_uuid", equals: convo.uuid } },
    })
    const mateCount = await db.notification.count({
      where: { type: "new_message", notifiable_id: mateId, data: { path: "$.conversation_uuid", equals: convo.uuid } },
    })
    expect(ownerCount).toBe(1)
    expect(mateCount).toBe(2)

    await db.inboundWebhookEvent.deleteMany({ where: { provider: "messenger", event_id: { in: [mid, mid2] } } })
    await db.channelAccount.delete({ where: { id: account.id } }).catch(() => {})
  }, 60_000)
})
