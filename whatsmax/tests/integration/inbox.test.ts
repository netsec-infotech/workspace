import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * Inbox module — conversations, replies, assignment, status, labels, notes and
 * canned replies, driven through /api/app/inbox with real tenants.
 *
 * Outbound sends deliberately use a bogus channel credential: the point is to
 * prove the send path degrades into a `failed` message instead of a 500, not
 * to talk to Meta.
 */

interface Conversation {
  id: number
  uuid: string
  status: string
  assigned_user_id: number | null
  assigned_to: string
}

let a: TestTenant
let b: TestTenant
let accountId: number
let contactId: number
let convoUuid: string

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

beforeAll(async () => {
  a = await createTenant("inbox-a")
  b = await createTenant("inbox-b")

  accountId = await makeChannelAccount(a, "Test WA Line")

  const contact = await a.client.post<{ id: number }>("/api/app/contacts", {
    phone_e164: "+15557770001",
    first_name: "Inbox",
    last_name: "Tester",
  })
  contactId = contact.body.id
}, 90_000)

afterAll(async () => {
  // Conversation/message rows hang off the tenant's contacts and channel accounts.
  for (const t of [a, b]) {
    if (!t) continue
    const convos = await db.conversation.findMany({
      where: { workspace_id: t.workspaceId },
      select: { id: true },
    })
    const ids = convos.map((c) => c.id)
    if (ids.length) {
      await db.inboxLabelConversation.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.internalNote.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.message.deleteMany({ where: { conversation_id: { in: ids } } })
      await db.conversation.deleteMany({ where: { id: { in: ids } } })
    }
    await db.inboxCannedReply.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.channelAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("channel accounts", () => {
  it("lists the account without ever exposing its credentials", async () => {
    const res = await a.client.get<Array<Record<string, unknown>>>("/api/app/channel-accounts")
    expect(res.status).toBe(200)
    const account = res.body.find((x) => x.id === accountId)
    expect(account).toBeTruthy()
    expect(account).not.toHaveProperty("credentials")
    expect(res.text).not.toContain("EAA-fake-token-for-tests")
  })

  it("stores the access token encrypted, not in plaintext", async () => {
    const row = await db.channelAccount.findUnique({ where: { id: accountId } })
    expect(row?.credentials).toBeTruthy()
    expect(row!.credentials).not.toContain("EAA-fake-token-for-tests")
  })

  it("rejects an unsupported channel", async () => {
    const res = await a.client.post("/api/app/channel-accounts", {
      channel: "carrier-pigeon",
      display_name: "Nope",
      access_token: "x",
    })
    expect(res.status).toBe(422)
  })

  it("does not list another tenant's accounts", async () => {
    const res = await b.client.get<Array<{ id: number }>>("/api/app/channel-accounts")
    expect(res.body.map((x) => x.id)).not.toContain(accountId)
  })
})

describe("conversations", () => {
  it("starts a conversation", async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/inbox/start", {
      contact_id: contactId,
      channel_account_id: accountId,
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.uuid).toBeTruthy()
    convoUuid = res.body.uuid
  })

  it("reuses the open conversation instead of creating a duplicate", async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/inbox/start", {
      contact_id: contactId,
      channel_account_id: accountId,
    })
    expect(res.body.uuid).toBe(convoUuid)
    const count = await db.conversation.count({
      where: { workspace_id: a.workspaceId, contact_id: contactId },
    })
    expect(count).toBe(1)
  })

  it("404s when the contact or channel belongs to another workspace", async () => {
    const otherAccount = await makeChannelAccount(b, "B line")
    const res = await a.client.post("/api/app/inbox/start", {
      contact_id: contactId,
      channel_account_id: otherAccount,
    })
    expect(res.status).toBe(404)
  })

  it("lists the conversation in the inbox", async () => {
    const res = await a.client.get<{ data?: Conversation[] } | Conversation[]>("/api/app/inbox")
    expect(res.status).toBe(200)
    const list = Array.isArray(res.body) ? res.body : (res.body.data ?? [])
    expect(list.some((c) => c.uuid === convoUuid)).toBe(true)
  })

  it("reads the conversation thread", async () => {
    const res = await a.client.get<{ uuid?: string; conversation?: { uuid: string } }>(
      `/api/app/inbox/${convoUuid}`
    )
    expect(res.status).toBe(200)
    const uuid = res.body.uuid ?? res.body.conversation?.uuid
    expect(uuid).toBe(convoUuid)
  })

  it("404s on an unknown conversation", async () => {
    const res = await a.client.get("/api/app/inbox/00000000-0000-0000-0000-000000000000")
    expect(res.status).toBe(404)
  })

  it("changes status and stamps resolved_at", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/status`, { status: "resolved" })
    expect([200, 204]).toContain(res.status)
    const row = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    expect(row?.status).toBe("resolved")
    expect(row?.resolved_at).toBeTruthy()

    await a.client.post(`/api/app/inbox/${convoUuid}/status`, { status: "open" })
  })

  it("rejects an unknown status", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/status`, { status: "archived" })
    expect(res.status).toBe(422)
  })

  it("toggles bot/human handover", async () => {
    const toBot = await a.client.post(`/api/app/inbox/${convoUuid}/handover`, { mode: "bot" })
    expect([200, 204]).toContain(toBot.status)
    expect((await db.conversation.findFirst({ where: { uuid: convoUuid } }))?.assigned_to).toBe("bot")

    const toHuman = await a.client.post(`/api/app/inbox/${convoUuid}/handover`, { mode: "human" })
    expect([200, 204]).toContain(toHuman.status)
    const row = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    expect(row?.assigned_to).toBe("human")
    expect(row?.handover_at).toBeTruthy()
  })

  it("accepts a typing indicator", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/typing`, { is_typing: true })
    expect([200, 202, 204]).toContain(res.status)
  })
})

describe("assignment", () => {
  it("assigns the conversation to a member of the workspace", async () => {
    const res = await a.client.post<{ assigned_to: { id: number } | null }>(
      `/api/app/inbox/${convoUuid}/assign`,
      { user_id: a.userId }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.assigned_to?.id).toBe(a.userId)
    expect((await db.conversation.findFirst({ where: { uuid: convoUuid } }))?.assigned_user_id).toBe(
      a.userId
    )
  })

  it("unassigns with a null user_id", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/assign`, { user_id: null })
    expect(res.status).toBe(200)
    expect((await db.conversation.findFirst({ where: { uuid: convoUuid } }))?.assigned_user_id).toBeNull()
  })

  it("refuses to assign a user from another workspace", async () => {
    const res = await a.client.post<{ assigned_to: { id: number; name: string } | null }>(
      `/api/app/inbox/${convoUuid}/assign`,
      { user_id: b.userId }
    )
    expect([403, 404, 422], `got ${res.status}: ${res.text}`).toContain(res.status)

    const row = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    expect(row?.assigned_user_id, "foreign user must not be assigned").not.toBe(b.userId)
  })

  it("does not leak a foreign user's name in the response", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/assign`, { user_id: b.userId })
    expect(res.text).not.toContain("inbox-b")
  })
})

describe("replies", () => {
  it("rejects an empty text reply with 422", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/reply`, { body: "   ", type: "text" })
    expect(res.status).toBe(422)
  })

  it("enforces the WhatsApp 24-hour session window for non-template messages", async () => {
    const res = await a.client.post<{ message: string }>(`/api/app/inbox/${convoUuid}/reply`, {
      body: "Hello there",
      type: "text",
    })
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/24-hour session/i)
  })

  it("records a failed message (not a 500) when the provider rejects the send", async () => {
    // Open the session window by simulating a recent inbound message.
    const convo = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    await db.message.create({
      data: {
        conversation_id: convo!.id,
        direction: "in",
        channel: "whatsapp",
        type: "text",
        body: "customer says hi",
        status: "delivered",
        sent_at: new Date(),
      },
    })
    await db.conversation.update({
      where: { id: convo!.id },
      data: { last_inbound_at: new Date(), last_message_at: new Date() },
    })

    const res = await a.client.post<{ status?: string; message?: { status: string } }>(
      `/api/app/inbox/${convoUuid}/reply`,
      { body: "Agent reply", type: "text" }
    )
    expect(res.status, res.text).toBe(200)

    const stored = await db.message.findFirst({
      where: { conversation_id: convo!.id, direction: "out" },
      orderBy: { id: "desc" },
    })
    expect(stored?.body).toBe("Agent reply")
    expect(stored?.status, "a bogus token must land as failed, not sent").toBe("failed")
    expect(stored?.error_json).toBeTruthy()
  })

  it("rejects a reply to another tenant's conversation", async () => {
    const res = await b.client.post(`/api/app/inbox/${convoUuid}/reply`, { body: "hi", type: "text" })
    expect(res.status).toBe(404)
  })
})

describe("labels on conversations", () => {
  let labelId: number

  it("attaches a label", async () => {
    const created = await a.client.post<{ id: number }>("/api/app/labels", { name: uniq("conv-label") })
    labelId = created.body.id

    const res = await a.client.post(`/api/app/inbox/${convoUuid}/labels`, { label_id: labelId })
    expect([200, 201, 204]).toContain(res.status)

    const convo = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    const pivot = await db.inboxLabelConversation.findFirst({
      where: { conversation_id: convo!.id, label_id: labelId },
    })
    expect(pivot).toBeTruthy()
  })

  it("detaches a label", async () => {
    const res = await a.client.delete(`/api/app/inbox/${convoUuid}/labels/${labelId}`)
    expect([200, 204]).toContain(res.status)
    const convo = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    expect(
      await db.inboxLabelConversation.count({ where: { conversation_id: convo!.id, label_id: labelId } })
    ).toBe(0)
  })

  it("refuses to attach another tenant's label", async () => {
    const foreign = await b.client.post<{ id: number }>("/api/app/labels", { name: uniq("b-label") })
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/labels`, { label_id: foreign.body.id })
    expect([403, 404, 422]).toContain(res.status)
  })
})

describe("internal notes", () => {
  it("adds a note to the conversation", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/notes`, { body: "Follow up Monday" })
    expect([200, 201]).toContain(res.status)
    const convo = await db.conversation.findFirst({ where: { uuid: convoUuid } })
    const note = await db.internalNote.findFirst({ where: { conversation_id: convo!.id } })
    expect(note?.body).toBe("Follow up Monday")
  })

  it("rejects an empty note", async () => {
    const res = await a.client.post(`/api/app/inbox/${convoUuid}/notes`, { body: "" })
    expect(res.status).toBe(422)
  })

  it("refuses to note another tenant's conversation", async () => {
    const res = await b.client.post(`/api/app/inbox/${convoUuid}/notes`, { body: "peeking" })
    expect(res.status).toBe(404)
  })
})

describe("canned replies", () => {
  let id: number
  const shortcut = uniq("greet").slice(0, 60)

  it("creates a canned reply", async () => {
    const res = await a.client.post<{ id: number; shortcut: string }>("/api/app/canned-replies", {
      shortcut,
      body: "Hi! How can we help?",
    })
    expect(res.status, res.text).toBe(201)
    id = res.body.id
  })

  it("lists canned replies", async () => {
    const res = await a.client.get<Array<{ id: number }>>("/api/app/canned-replies")
    expect(res.body.map((r) => r.id)).toContain(id)
  })

  it("rejects an empty body", async () => {
    const res = await a.client.post("/api/app/canned-replies", { shortcut: uniq("s"), body: "" })
    expect(res.status).toBe(422)
  })

  it("does not expose them to another tenant", async () => {
    const res = await b.client.get<Array<{ id: number }>>("/api/app/canned-replies")
    expect(res.body.map((r) => r.id)).not.toContain(id)
  })

  it("deletes a canned reply", async () => {
    const res = await a.client.delete(`/api/app/canned-replies/${id}`)
    expect([200, 204]).toContain(res.status)
  })
})
