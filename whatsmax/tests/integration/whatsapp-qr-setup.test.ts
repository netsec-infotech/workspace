import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db } from "../helpers/db"
import { randomUUID } from "node:crypto"

/**
 * QR-linked WhatsApp: account creation, the consent gate, tenancy isolation and
 * the connect-dialog state route.
 *
 * Nothing here opens a socket. The routes that need the gateway are exercised
 * for their guards — consent, scoping, and the error surfaced when no gateway is
 * running — which is exactly the behaviour a customer hits when the process is
 * not started. Actually linking a number needs a real phone and lives in the
 * manual QA checklist.
 */

let a: TestTenant
let b: TestTenant
let anon: Client
let accountA: number

beforeAll(async () => {
  a = await createTenant("waqr-a")
  b = await createTenant("waqr-b")
  anon = new Client()
})

afterAll(async () => {
  await db.whatsappQrSession.deleteMany({ where: { workspace_id: a.workspaceId } })
  await db.whatsappQrSession.deleteMany({ where: { workspace_id: b.workspaceId } })
  await db.channelAccount.deleteMany({ where: { workspace_id: a.workspaceId } })
  await db.channelAccount.deleteMany({ where: { workspace_id: b.workspaceId } })
})

describe("creating a QR account", () => {
  it("refuses without the risk acknowledgement", async () => {
    // The consent gate is the whole point: this links a real number to an
    // unofficial transport that can get it banned.
    const res = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "No consent",
      consented: false,
    })
    expect(res.status).toBe(422)

    const missing = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "No consent field",
    })
    expect(missing.status).toBe(422)
  })

  it("requires a display name", async () => {
    const res = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "",
      consented: true,
    })
    expect(res.status).toBe(422)
  })

  it("creates an inactive account with the consent recorded", async () => {
    const res = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "Support line",
      consented: true,
    })
    expect(res.status).toBe(201)
    accountA = (res.body as { id: number }).id
    expect(accountA).toBeGreaterThan(0)

    const account = await db.channelAccount.findUnique({ where: { id: accountA } })
    expect(account?.channel).toBe("whatsapp_qr")
    expect(account?.provider).toBe("baileys")
    // Never "active" before a socket opens — an account that has never linked
    // must not show up in pickers as something that can send.
    expect(account?.status).toBe("inactive")

    const session = await db.whatsappQrSession.findUnique({
      where: { channel_account_id: accountA },
    })
    expect(session?.status).toBe("closed")
    expect(session?.consented_at).toBeTruthy()
    expect(session?.consented_by).toBe(a.userId)
    expect(session?.creds_enc).toBeNull()
  })

  it("rejects an anonymous caller", async () => {
    const res = await anon.post("/api/app/whatsapp-qr/accounts", {
      display_name: "Anon",
      consented: true,
    })
    expect([401, 403]).toContain(res.status)
  })
})

describe("listing", () => {
  it("returns only this workspace's accounts", async () => {
    const mine = await a.client.get("/api/app/whatsapp-qr/accounts")
    expect(mine.status).toBe(200)
    const ids = (mine.body as { id: number }[]).map((r) => r.id)
    expect(ids).toContain(accountA)

    const theirs = await b.client.get("/api/app/whatsapp-qr/accounts")
    expect(theirs.status).toBe(200)
    expect((theirs.body as { id: number }[]).map((r) => r.id)).not.toContain(accountA)
  })
})

describe("state route", () => {
  it("reports a closed, unlinked session", async () => {
    const res = await a.client.get(`/api/app/whatsapp-qr/accounts/${accountA}/state`)
    expect(res.status).toBe(200)
    const body = res.body as Record<string, unknown>
    expect(body.status).toBe("closed")
    expect(body.qr).toBeNull()
    expect(body.consented_at).toBeTruthy()
    // No gateway has heartbeated, so the UI must be able to say so rather than
    // blaming the customer's phone.
    expect(body.gateway_alive).toBe(false)
  })

  it("404s for another workspace's account", async () => {
    // 404, not 403: a foreign id should not be confirmed to exist.
    const res = await b.client.get(`/api/app/whatsapp-qr/accounts/${accountA}/state`)
    expect(res.status).toBe(404)
  })

  it("404s for an unknown id", async () => {
    const res = await a.client.get("/api/app/whatsapp-qr/accounts/99999999/state")
    expect(res.status).toBe(404)
  })
})

describe("connect", () => {
  it("is scoped to the workspace", async () => {
    const res = await b.client.post(`/api/app/whatsapp-qr/accounts/${accountA}/connect`, {})
    expect(res.status).toBe(404)
  })

  it("refuses to link a number WhatsApp has blocked", async () => {
    await db.whatsappQrSession.update({
      where: { channel_account_id: accountA },
      data: { status: "banned" },
    })
    const res = await a.client.post(`/api/app/whatsapp-qr/accounts/${accountA}/connect`, {})
    expect(res.status).toBe(422)
    expect(String((res.body as { message?: string }).message ?? "")).toMatch(/blocked/i)

    await db.whatsappQrSession.update({
      where: { channel_account_id: accountA },
      data: { status: "closed" },
    })
  })

  it("refuses without consent on the session", async () => {
    await db.whatsappQrSession.update({
      where: { channel_account_id: accountA },
      data: { consented_at: null },
    })
    const res = await a.client.post(`/api/app/whatsapp-qr/accounts/${accountA}/connect`, {})
    expect(res.status).toBe(422)

    await db.whatsappQrSession.update({
      where: { channel_account_id: accountA },
      data: { consented_at: new Date() },
    })
  })
})

describe("pairing code", () => {
  it("validates the phone number before calling the gateway", async () => {
    const res = await a.client.post(`/api/app/whatsapp-qr/accounts/${accountA}/pairing-code`, {
      phone: "123",
    })
    expect(res.status).toBe(422)
  })

  it("is scoped to the workspace", async () => {
    const res = await b.client.post(`/api/app/whatsapp-qr/accounts/${accountA}/pairing-code`, {
      phone: "+8801700000000",
    })
    expect(res.status).toBe(404)
  })
})

describe("management", () => {
  it("renames an account", async () => {
    const res = await a.client.patch(`/api/app/whatsapp-qr/accounts/${accountA}`, {
      display_name: "Renamed line",
    })
    expect(res.status).toBe(200)

    const account = await db.channelAccount.findUnique({ where: { id: accountA } })
    expect(account?.display_name).toBe("Renamed line")
  })

  it("will not let another workspace rename or delete it", async () => {
    expect((await b.client.patch(`/api/app/whatsapp-qr/accounts/${accountA}`, {
      display_name: "Hijacked",
    })).status).toBe(404)

    expect((await b.client.delete(`/api/app/whatsapp-qr/accounts/${accountA}`)).status).toBe(404)

    const account = await db.channelAccount.findUnique({ where: { id: accountA } })
    expect(account?.display_name).toBe("Renamed line")
  })

  it("deletes the account and its session, keeping conversation history", async () => {
    const created = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "Throwaway",
      consented: true,
    })
    const id = (created.body as { id: number }).id

    const contact = await db.contact.create({
      data: {
        uuid: randomUUID(),
        workspace_id: a.workspaceId,
        phone_e164: `+8801${Date.now().toString().slice(-9)}`,
      },
    })
    const conversation = await db.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: a.workspaceId,
        channel_account_id: id,
        contact_id: contact.id,
      },
    })

    const res = await a.client.delete(`/api/app/whatsapp-qr/accounts/${id}`)
    expect([200, 204]).toContain(res.status)

    expect(await db.channelAccount.findUnique({ where: { id } })).toBeNull()
    expect(
      await db.whatsappQrSession.findUnique({ where: { channel_account_id: id } })
    ).toBeNull()

    // The thread survives with its channel detached — deleting a connection
    // must not destroy the customer's message history.
    const kept = await db.conversation.findUnique({ where: { id: conversation.id } })
    expect(kept).not.toBeNull()
    expect(kept?.channel_account_id).toBeNull()

    await db.conversation.delete({ where: { id: conversation.id } })
    await db.contact.delete({ where: { id: contact.id } })
  })
})

describe("auth-key cascade", () => {
  it("removes Signal keys with the session", async () => {
    const created = await a.client.post("/api/app/whatsapp-qr/accounts", {
      display_name: "Cascade",
      consented: true,
    })
    const id = (created.body as { id: number }).id
    const session = await db.whatsappQrSession.findUniqueOrThrow({
      where: { channel_account_id: id },
    })

    await db.whatsappQrAuthKey.create({
      data: {
        session_id: session.id,
        key_type: "pre-key",
        key_id: "1",
        value_enc: "encrypted",
      },
    })

    await db.whatsappQrSession.delete({ where: { id: session.id } })

    // Orphaned key material would otherwise sit in the database forever.
    expect(await db.whatsappQrAuthKey.count({ where: { session_id: session.id } })).toBe(0)

    await db.channelAccount.delete({ where: { id } })
  })
})
