import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"
import { encryptJson } from "@/lib/crypto"

/**
 * Channel Setup — the WhatsApp manual connect route, the Instagram / Messenger /
 * WeChat connect routes and the channel-account management endpoints.
 *
 * Nothing here talks to a provider: every request is stopped by validation, auth
 * or a tenancy guard before a Graph or WeChat call would be made. Accounts used for the
 * management endpoints are inserted directly, without credentials, so the
 * webhook-health diagnosis short-circuits locally as well.
 */

let a: TestTenant
let b: TestTenant
let anon: Client
let igA: number
let igB: number
let waA: number
let inactiveA: number

const wabaId = () => String(Date.now()).slice(-9) + Math.floor(Math.random() * 1000)

beforeAll(async () => {
  a = await createTenant("setup-a")
  b = await createTenant("setup-b")
  anon = new Client()

  const ig = await db.channelAccount.create({
    data: {
      workspace_id: a.workspaceId,
      channel: "instagram",
      provider: "meta",
      display_name: "Zeta IG",
      status: "active",
      meta_json: { instagram_page_id: "17840000000", facebook_page_id: "555000" },
    },
  })
  igA = ig.id

  const wa = await db.channelAccount.create({
    data: {
      workspace_id: a.workspaceId,
      channel: "whatsapp",
      provider: "meta",
      display_name: "Alpha WA",
      phone_number_id: `pn_${uniq("x")}`,
      business_account_id: `waba_${uniq("y")}`,
      credentials: encryptJson({ access_token: "EAA-fake" }),
      status: "active",
    },
  })
  waA = wa.id

  const inactive = await db.channelAccount.create({
    data: {
      workspace_id: a.workspaceId,
      channel: "messenger",
      provider: "meta",
      display_name: "Dormant page",
      status: "inactive",
      meta_json: { page_id: "1" },
    },
  })
  inactiveA = inactive.id

  const other = await db.channelAccount.create({
    data: {
      workspace_id: b.workspaceId,
      channel: "instagram",
      provider: "meta",
      display_name: "Other tenant IG",
      status: "active",
      meta_json: { instagram_page_id: "17849999999" },
    },
  })
  igB = other.id
}, 90_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.channelAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappBusinessAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("POST /api/app/whatsapp/manual", () => {
  it("requires a signed-in user", async () => {
    const res = await anon.post("/api/app/whatsapp/manual", {
      waba_id: "111222333",
      access_token: "x",
    })
    expect(res.status).toBe(401)
  })

  it("rejects a missing WABA id / token with 422 and creates nothing", async () => {
    const res = await a.client.post<{ errors: Record<string, string[]> }>(
      "/api/app/whatsapp/manual",
      { access_token: "MANUAL_TOKEN" }
    )
    expect(res.status).toBe(422)
    expect(res.body.errors).toHaveProperty("waba_id")

    const res2 = await a.client.post<{ errors: Record<string, string[]> }>(
      "/api/app/whatsapp/manual",
      { waba_id: "111222333" }
    )
    expect(res2.status).toBe(422)
    expect(res2.body.errors).toHaveProperty("access_token")
  })

  it("rejects a non-numeric WABA id before touching Meta", async () => {
    const id = `../${wabaId()}`
    const res = await a.client.post("/api/app/whatsapp/manual", {
      waba_id: id,
      access_token: "MANUAL_TOKEN",
    })
    expect(res.status).toBe(422)
    expect(res.text).toContain("numeric")
    expect(await db.whatsappBusinessAccount.count({ where: { waba_id: id } })).toBe(0)
  })

  it("rejects a non-numeric phone number id", async () => {
    const res = await a.client.post("/api/app/whatsapp/manual", {
      waba_id: wabaId(),
      access_token: "MANUAL_TOKEN",
      phone_number_id: "not-a-phone-id",
    })
    expect(res.status).toBe(422)
    expect(res.text).toContain("Phone number ID")
  })

  it("rejects an over-long token", async () => {
    const res = await a.client.post("/api/app/whatsapp/manual", {
      waba_id: wabaId(),
      access_token: "x".repeat(1025),
    })
    expect(res.status).toBe(422)
  })
})

describe("WeChat connect route", () => {
  const route = "/api/app/inbox/setup/wechat"

  it("requires a signed-in user", async () => {
    const res = await anon.post(route, { app_id: "wx1234567890abcdef", app_secret: "secret" })
    expect(res.status).toBe(401)
  })

  it("validates the AppID and AppSecret before reaching WeChat", async () => {
    const missingSecret = await a.client.post<{ errors: Record<string, string[]> }>(route, {
      app_id: "wx1234567890abcdef",
    })
    expect(missingSecret.status).toBe(422)
    expect(missingSecret.body.errors).toHaveProperty("app_secret")

    const missingId = await a.client.post<{ errors: Record<string, string[]> }>(route, {
      app_secret: "APP_SECRET",
    })
    expect(missingId.status).toBe(422)
    expect(missingId.body.errors).toHaveProperty("app_id")

    // A path-shaped AppID would otherwise be interpolated into an API URL.
    const traversal = await a.client.post(route, {
      app_id: "../cgi-bin/token",
      app_secret: "APP_SECRET",
    })
    expect(traversal.status).toBe(422)
  })

  it("rejects an EncodingAESKey that is not the console's 43 characters", async () => {
    const res = await a.client.post(route, {
      app_id: "wx1234567890abcdef",
      app_secret: "APP_SECRET",
      encoding_aes_key: "tooshort",
    })
    expect(res.status).toBe(422)
    expect(await db.channelAccount.count({ where: { workspace_id: a.workspaceId, channel: "wechat" } })).toBe(0)
  })
})

describe("Instagram / Messenger connect routes", () => {
  const routes = [
    "/api/app/inbox/setup/manual/instagram",
    "/api/app/inbox/setup/manual/messenger",
  ]

  it("manual routes require a signed-in user", async () => {
    for (const r of routes) {
      expect((await anon.post(r, { page_id: "555000", access_token: "x" })).status).toBe(401)
    }
  })

  it("manual routes validate page_id + access_token", async () => {
    for (const r of routes) {
      const missing = await a.client.post<{ errors: Record<string, string[]> }>(r, {
        access_token: "PAGE_TOKEN",
      })
      expect(missing.status).toBe(422)
      expect(missing.body.errors).toHaveProperty("page_id")

      const nonNumeric = await a.client.post(r, {
        page_id: "me/accounts",
        access_token: "PAGE_TOKEN",
      })
      expect(nonNumeric.status).toBe(422)
      expect(nonNumeric.text).toContain("numeric")

      const noToken = await a.client.post<{ errors: Record<string, string[]> }>(r, {
        page_id: "555000",
      })
      expect(noToken.status).toBe(422)
      expect(noToken.body.errors).toHaveProperty("access_token")
    }
  })

  it("embedded-signup routes require a code and a signed-in user", async () => {
    for (const ch of ["instagram", "messenger"]) {
      const r = `/api/app/inbox/setup/embedded-signup/${ch}`
      expect((await anon.post(r, { code: "abc" })).status).toBe(401)
      const res = await a.client.post<{ errors: Record<string, string[]> }>(r, {})
      expect(res.status).toBe(422)
      expect(res.body.errors).toHaveProperty("code")
    }
  })

  it("did not create any channel account through the rejected requests", async () => {
    const count = await db.channelAccount.count({ where: { workspace_id: a.workspaceId } })
    expect(count).toBe(3)
  })
})

describe("GET /api/app/channel-accounts", () => {
  it("lists only active accounts, grouped by channel then name, without credentials", async () => {
    const res = await a.client.get<Array<Record<string, unknown>>>("/api/app/channel-accounts")
    expect(res.status).toBe(200)
    const ids = res.body.map((x) => x.id)
    expect(ids).toContain(igA)
    expect(ids).toContain(waA)
    expect(ids).not.toContain(inactiveA)
    expect(ids).not.toContain(igB)
    expect(res.text).not.toContain("EAA-fake")

    // whatsapp sorts before instagram (enum order), regardless of display name.
    expect(ids.indexOf(waA)).toBeLessThan(ids.indexOf(igA))
    const channels = res.body.map((x) => x.channel as string)
    const grouped = [...channels].sort(
      (x, y) => ["whatsapp", "instagram", "messenger", "sms", "email"].indexOf(x) -
        ["whatsapp", "instagram", "messenger", "sms", "email"].indexOf(y)
    )
    expect(channels).toEqual(grouped)
  })
})

describe("channel account management", () => {
  it("webhook-health / resubscribe / delete are refused anonymously", async () => {
    expect((await anon.get(`/api/app/channel-accounts/${igA}/webhook-health`)).status).toBe(401)
    expect((await anon.post(`/api/app/channel-accounts/${igA}/resubscribe`)).status).toBe(401)
    expect((await anon.delete(`/api/app/channel-accounts/${igA}`)).status).toBe(401)
  })

  it("hides another tenant's account (404) from health, resubscribe and delete", async () => {
    expect((await a.client.get(`/api/app/channel-accounts/${igB}/webhook-health`)).status).toBe(404)
    expect((await a.client.post(`/api/app/channel-accounts/${igB}/resubscribe`)).status).toBe(404)
    expect((await a.client.delete(`/api/app/channel-accounts/${igB}`)).status).toBe(404)
    expect(await db.channelAccount.count({ where: { id: igB } })).toBe(1)
  })

  it("refuses WhatsApp accounts (403) — they are managed through their WABA", async () => {
    expect((await a.client.get(`/api/app/channel-accounts/${waA}/webhook-health`)).status).toBe(403)
    expect((await a.client.post(`/api/app/channel-accounts/${waA}/resubscribe`)).status).toBe(403)
    expect((await a.client.delete(`/api/app/channel-accounts/${waA}`)).status).toBe(403)
    expect(await db.channelAccount.count({ where: { id: waA } })).toBe(1)
  })

  it("diagnoses an account with no stored token locally", async () => {
    const res = await a.client.get<{
      ok: boolean
      checks: Array<{ key: string; ok: boolean; severity: string; detail: string }>
    }>(`/api/app/channel-accounts/${igA}/webhook-health`)
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(false)
    const keys = res.body.checks.map((c) => c.key)
    expect(keys).toContain("app_credentials")
    expect(keys).toContain("page_subscription")
    expect(keys).toContain("queue_worker")
    expect(keys).toContain("last_inbound")
    const page = res.body.checks.find((c) => c.key === "page_subscription")!
    expect(page.ok).toBe(false)
    expect(page.detail).toContain("reconnect")
    const last = res.body.checks.find((c) => c.key === "last_inbound")!
    expect(last.severity).toBe("info")
    expect(last.detail).toContain("No inbound message")
  })

  it("deletes the tenant's own Instagram account", async () => {
    const res = await a.client.delete(`/api/app/channel-accounts/${igA}`)
    expect(res.status).toBe(204)
    expect(await db.channelAccount.count({ where: { id: igA } })).toBe(0)
  })
})

describe("/app/whatsapp/setup", () => {
  it("redirects to Channel Setup", async () => {
    const res = await a.client.raw("/app/whatsapp/setup")
    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get("location") ?? "").toContain("/app/inbox/setup")
  })
})
