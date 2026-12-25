import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"
import { Client } from "../helpers/http"

/**
 * Broadcasting gateways + guards: SMS provider cards (field catalogue, masked
 * credentials, merge-on-blank, default flag, remove), the workspace email
 * server (blank password keeps the stored one, delete, test-email 422 without
 * a config), the draft-only delete guard, the launch response shape, the
 * per-campaign show payload, and the public tracking endpoints.
 */

let a: TestTenant
let b: TestTenant

beforeAll(async () => {
  a = await createTenant("bgw-a")
  b = await createTenant("bgw-b")
}, 90_000)

afterAll(async () => {
  for (const t of [a, b]) {
    await db.campaignRecipient.deleteMany({ where: { campaign: { workspace_id: t.workspaceId } } })
    await db.campaign.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.smsProviderConfig.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.workspaceSmtpConfig.deleteMany({ where: { workspace_id: t.workspaceId } })
    await t.destroy()
  }
})

interface ProviderView {
  provider: string
  label: string
  fields: { key: string; label: string; type: string; required: boolean }[]
  configured: boolean
  default: boolean
  sender_id: string
  masked: Record<string, string>
}

describe("SMS gateways", () => {
  it("lists all 15 providers with their field definitions", async () => {
    const res = await a.client.get<{ providers: ProviderView[] }>("/api/app/sms-providers")
    expect(res.status).toBe(200)
    expect(res.body.providers).toHaveLength(15)
    const mb = res.body.providers.find((p) => p.provider === "messagebird")!
    expect(mb.fields.map((f) => f.key)).toEqual(["api_key", "originator"])
    expect(mb.configured).toBe(false)
    const msg91 = res.body.providers.find((p) => p.provider === "msg91")
    expect(msg91?.fields.map((f) => f.key)).toContain("auth_key")
  })

  it("404s an unknown provider", async () => {
    const res = await a.client.put("/api/app/sms-providers/carrier_pigeon", { credentials: { api_key: "x" } })
    expect(res.status).toBe(404)
  })

  it("saves a provider, stores credentials encrypted and returns them masked", async () => {
    const res = await a.client.put<{ configured: boolean; masked: Record<string, string>; default: boolean }>(
      "/api/app/sms-providers/messagebird",
      { credentials: { api_key: "live_secret_key", originator: "ACME" }, sender_id: "ACME", default: true }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.configured).toBe(true)
    expect(res.body.default).toBe(true)
    expect(res.body.masked.api_key).toMatch(/^•+$/)

    const row = await db.smsProviderConfig.findFirst({ where: { workspace_id: a.workspaceId, provider: "messagebird" } })
    expect(row?.is_default).toBe(true)
    expect(row?.credentials).not.toContain("live_secret_key")

    const list = await a.client.get<{ providers: ProviderView[] }>("/api/app/sms-providers")
    const mb = list.body.providers.find((p) => p.provider === "messagebird")!
    expect(mb.configured).toBe(true)
    expect(mb.masked.api_key).toMatch(/^•+$/)
    expect(mb.sender_id).toBe("ACME")
  })

  it("keeps the stored credential when the UI echoes a blank or masked value", async () => {
    const res = await a.client.put("/api/app/sms-providers/messagebird", {
      credentials: { api_key: "••••••••••••", originator: "" },
      sender_id: "ACME2",
      default: true,
    })
    expect(res.status, res.text).toBe(200)
    const list = await a.client.get<{ providers: ProviderView[] }>("/api/app/sms-providers")
    const mb = list.body.providers.find((p) => p.provider === "messagebird")!
    expect(mb.configured).toBe(true)
    expect(mb.sender_id).toBe("ACME2")
    expect(Object.keys(mb.masked).sort()).toEqual(["api_key", "originator"])
  })

  it("accepts the five providers the old enum could not store", async () => {
    for (const [provider, credentials] of [
      ["plivo", { auth_id: "MA", auth_token: "t" }],
      ["telnyx", { api_key: "k" }],
      ["infobip", { api_key: "k", base_url: "xyz.api.infobip.com" }],
      ["clicksend", { username: "u", api_key: "k" }],
      ["msg91", { auth_key: "k" }],
    ] as const) {
      const res = await a.client.put(`/api/app/sms-providers/${provider}`, { credentials })
      expect(res.status, `${provider}: ${res.text}`).toBe(200)
    }
    const rows = await db.smsProviderConfig.findMany({ where: { workspace_id: a.workspaceId } })
    expect(rows.map((r) => r.provider).sort()).toEqual(["clicksend", "infobip", "messagebird", "msg91", "plivo", "telnyx"])
  })

  it("making another provider default clears the previous default", async () => {
    await a.client.put("/api/app/sms-providers/plivo", { credentials: {}, default: true })
    const rows = await db.smsProviderConfig.findMany({ where: { workspace_id: a.workspaceId, is_default: true } })
    expect(rows.map((r) => r.provider)).toEqual(["plivo"])
  })

  it("is invisible to another tenant and removable by provider slug", async () => {
    const other = await b.client.get<{ providers: ProviderView[] }>("/api/app/sms-providers")
    expect(other.body.providers.find((p) => p.provider === "messagebird")?.configured).toBe(false)

    const res = await a.client.delete("/api/app/sms-providers/messagebird")
    expect(res.status).toBe(204)
    expect(await db.smsProviderConfig.findFirst({ where: { workspace_id: a.workspaceId, provider: "messagebird" } })).toBeNull()
    // Removing a known provider with nothing stored is a no-op, not an error.
    expect((await a.client.delete("/api/app/sms-providers/messagebird")).status).toBe(204)
  })
})

describe("email server", () => {
  const base = {
    host: "smtp.example.test",
    port: 587,
    username: "apikey",
    encryption: "tls",
    from_email: "noreply@example.test",
    from_name: "Example",
  }

  it("has no config initially and refuses a test email", async () => {
    expect((await a.client.get("/api/app/email-server")).body).toBeNull()
    const res = await a.client.post<{ message: string }>("/api/app/email-server/test", { email: "qa@example.test" })
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/No workspace SMTP configured/)
  })

  it("requires a password on first save and validates the port range", async () => {
    expect((await a.client.put("/api/app/email-server", { ...base, password: "" })).status).toBe(422)
    expect((await a.client.put("/api/app/email-server", { ...base, port: 70000, password: "p" })).status).toBe(422)
    expect((await a.client.put("/api/app/email-server", { ...base, username: "", password: "p" })).status).toBe(422)
  })

  it("saves, never exposes the password, and keeps it when re-saved blank", async () => {
    const first = await a.client.put("/api/app/email-server", { ...base, password: "s3cret" })
    expect(first.status, first.text).toBe(200)
    const before = await db.workspaceSmtpConfig.findFirst({ where: { workspace_id: a.workspaceId } })
    expect(before?.password).toBeTruthy()
    expect(before?.password).not.toBe("s3cret")

    const shown = await a.client.get<{ password: string; summary: string; host: string }>("/api/app/email-server")
    expect(shown.body.password).toBe("")
    expect(shown.body.summary).toBe("smtp.example.test:587 (tls)")

    const second = await a.client.put("/api/app/email-server", { ...base, from_name: "Example 2", password: "", is_active: false })
    expect(second.status, second.text).toBe(200)
    const after = await db.workspaceSmtpConfig.findFirst({ where: { workspace_id: a.workspaceId } })
    expect(after?.password).toBe(before?.password)
    expect(after?.from_name).toBe("Example 2")
    expect(after?.is_active).toBe(false)
  })

  it("only tests through an ACTIVE workspace config", async () => {
    const res = await a.client.post("/api/app/email-server/test", { email: "qa@example.test" })
    expect(res.status).toBe(422)
  })

  it("removes the configuration", async () => {
    expect((await a.client.delete("/api/app/email-server")).status).toBe(204)
    expect(await db.workspaceSmtpConfig.findFirst({ where: { workspace_id: a.workspaceId } })).toBeNull()
    expect((await a.client.get("/api/app/email-server")).body).toBeNull()
  })
})

describe("campaign guards + show payload", () => {
  const draft = () => ({
    name: uniq("guard"),
    channel: "email",
    audience_type: "contact_list",
    payload_json: { subject: "Hi", body: "<p>Hi</p>", track_clicks: true, reply_to: "r@example.test" },
  })

  it("a scheduled create is still a draft (launch runs the checks)", async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns", {
      ...draft(),
      schedule_at: new Date(Date.now() + 86_400_000).toISOString(),
    })
    expect(res.status, res.text).toBe(201)
    const row = await db.campaign.findFirst({ where: { uuid: res.body.uuid } })
    expect(row?.status).toBe("draft")
    expect(row?.schedule_at).not.toBeNull()
  })

  it("show returns campaign + stats (with clicked/unsubscribed) + recent sample", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/campaigns", draft())
    const res = await a.client.get<{
      campaign: { uuid: string; payload_json: Record<string, unknown> }
      stats: Record<string, number>
      sample: unknown[]
    }>(`/api/app/campaigns/${created.body.uuid}`)
    expect(res.status).toBe(200)
    expect(res.body.campaign.payload_json.track_clicks).toBe(true)
    expect(res.body.campaign.payload_json.reply_to).toBe("r@example.test")
    expect(res.body.stats).toMatchObject({ total: 0, clicked: 0, unsubscribed: 0 })
    expect(res.body.sample).toEqual([])
  })

  it("launch rejects a malformed schedule_at with 422 (not a 500)", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/campaigns", draft())
    const res = await a.client.post(`/api/app/campaigns/${created.body.uuid}/launch`, { schedule_at: "next tuesday" })
    expect(res.status).toBe(422)
    expect((await db.campaign.findFirst({ where: { uuid: created.body.uuid } }))?.status).toBe("draft")
  })

  it("launch answers with the queue shape and only drafts can be deleted", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/campaigns", draft())
    const uuid = created.body.uuid

    const launched = await a.client.post<{ uuid: string; status: string; scheduled: boolean; schedule_at: string | null }>(
      `/api/app/campaigns/${uuid}/launch`
    )
    expect(launched.status, launched.text).toBe(200)
    expect(launched.body).toMatchObject({ uuid, status: "queued", scheduled: false, schedule_at: null })

    const del = await a.client.delete<{ message: string }>(`/api/app/campaigns/${uuid}`)
    expect(del.status).toBe(422)
    expect(del.body.message).toMatch(/draft/i)
    expect(await db.campaign.findFirst({ where: { uuid } })).not.toBeNull()
  })

  it("deletes a draft (204) and 404s across tenants", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/campaigns", draft())
    const uuid = created.body.uuid
    expect((await b.client.delete(`/api/app/campaigns/${uuid}`)).status).toBe(404)
    expect((await a.client.delete(`/api/app/campaigns/${uuid}`)).status).toBe(204)
    expect(await db.campaign.findFirst({ where: { uuid } })).toBeNull()
  })

  it("filters the paginated list by channel and status", async () => {
    await a.client.post("/api/app/campaigns", { ...draft(), channel: "sms", payload_json: { body: "hi" } })
    const email = await a.client.get<{ data: { channel: string }[] }>("/api/app/campaigns?channel=email")
    expect(email.body.data.length).toBeGreaterThan(0)
    expect(email.body.data.every((c) => c.channel === "email")).toBe(true)
    const sending = await a.client.get<{ data: unknown[] }>("/api/app/campaigns?status=sending")
    expect(sending.body.data).toEqual([])
    expect((await a.client.get("/api/app/campaigns?status=bogus")).status).toBe(422)
  })
})

describe("public tracking + DLR endpoints", () => {
  const anon = new Client()

  it("serves the open pixel for an unknown token without leaking anything", async () => {
    const res = await anon.raw("/api/track/email/open/not-a-real-token")
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("image/gif")
  })

  it("refuses a click redirect with a bad signature (no open redirect)", async () => {
    const res = await anon.raw("/api/track/email/click?token=x&url=https://evil.test&sig=bad", { redirect: "manual" })
    expect(res.status).toBe(403)
  })

  it("renders the unsubscribe page for an unknown token", async () => {
    const res = await anon.raw("/api/track/email/unsubscribe/not-a-real-token")
    expect(res.status).toBe(200)
    expect(await res.text()).toMatch(/Invalid or already processed/)
  })

  it("SMS DLR: unknown provider 404s, known provider always 200s", async () => {
    expect((await anon.raw("/api/webhooks/sms/carrier_pigeon", { method: "POST" })).status).toBe(404)
    const res = await anon.raw("/api/webhooks/sms/sms_dot_bd?batch_id=x&status=DELIVRD")
    expect(res.status).toBe(200)
  })
})
