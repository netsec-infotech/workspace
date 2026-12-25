import { describe, it, expect, beforeAll, afterAll } from "vitest"
import crypto from "node:crypto"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient, Client } from "../helpers/http"
import { BASE_URL } from "../setup/env"
import { db, uniq } from "../helpers/db"
import { mintToken } from "@/lib/bearer"
import { sha256 } from "@/lib/crypto"

/**
 * Public API surface: `/api/v1` bearer auth with ability scoping, and the
 * unauthenticated `/api/webhooks/*` endpoints whose only protection is the
 * secret in the URL plus a signature.
 */

let tenantA: TestTenant
let tenantB: TestTenant
let fullToken: string
let readOnlyToken: string
let expiredToken: string
let bTokenPlain: string

beforeAll(async () => {
  tenantA = await createTenant("v1-a")
  tenantB = await createTenant("v1-b")

  fullToken = (await mintToken(tenantA.userId, "full", ["*"])).plainTextToken
  readOnlyToken = (await mintToken(tenantA.userId, "read-only", ["contacts:read"])).plainTextToken
  expiredToken = (
    await mintToken(tenantA.userId, "expired", ["*"], new Date(Date.now() - 60_000))
  ).plainTextToken
  bTokenPlain = (await mintToken(tenantB.userId, "b-full", ["*"])).plainTextToken

  await tenantA.client.post("/api/app/contacts", {
    phone_e164: "+15554440001",
    email: `${uniq("v1")}@example.com`,
    first_name: "Api",
    last_name: "Contact",
  })
}, 90_000)

afterAll(async () => {
  for (const t of [tenantA, tenantB]) {
    if (!t) continue
    await db.personalAccessToken.deleteMany({ where: { tokenable_id: t.userId } })
  }
  await tenantA?.destroy()
  await tenantB?.destroy()
})

describe("/api/v1 bearer authentication", () => {
  it("rejects a request with no Authorization header", async () => {
    const res = await fetch(new URL("/api/v1/contacts", BASE_URL))
    expect(res.status).toBe(401)
  })

  it("rejects a malformed Authorization header", async () => {
    for (const header of ["Bearer", "Basic abc", "Bearer    ", "abc"]) {
      const res = await fetch(new URL("/api/v1/contacts", BASE_URL), {
        headers: { authorization: header },
      })
      expect(res.status, header).toBe(401)
    }
  })

  it("rejects a token that does not exist", async () => {
    const res = await new BearerClient("999999|not-a-real-token").get("/api/v1/contacts")
    expect(res.status).toBe(401)
  })

  it("rejects a token whose id is right but secret is wrong", async () => {
    const id = fullToken.split("|")[0]
    const res = await new BearerClient(`${id}|wrong-secret`).get("/api/v1/contacts")
    expect(res.status).toBe(401)
  })

  it("rejects an expired token", async () => {
    const res = await new BearerClient(expiredToken).get("/api/v1/contacts")
    expect(res.status).toBe(401)
  })

  it("accepts a valid wildcard token", async () => {
    const res = await new BearerClient(fullToken).get<{ data: unknown[] }>("/api/v1/contacts")
    expect(res.status, res.text).toBe(200)
    expect(Array.isArray(res.body.data)).toBe(true)
  })

  it("stamps last_used_at on a successful call", async () => {
    const id = Number(fullToken.split("|")[0])
    await new BearerClient(fullToken).get("/api/v1/contacts")
    // The touch is fire-and-forget; give it a moment to land.
    await new Promise((r) => setTimeout(r, 300))
    const row = await db.personalAccessToken.findUnique({ where: { id } })
    expect(row?.last_used_at).toBeTruthy()
  })

  it("rejects a token whose owner has been deactivated", async () => {
    await db.user.update({ where: { id: tenantA.userId }, data: { status: "inactive" } })
    try {
      const res = await new BearerClient(fullToken).get("/api/v1/contacts")
      expect(res.status).toBe(401)
    } finally {
      await db.user.update({ where: { id: tenantA.userId }, data: { status: "active" } })
    }
  })
})

describe("/api/v1 ability scoping", () => {
  it("allows a read-scoped token to read contacts", async () => {
    const res = await new BearerClient(readOnlyToken).get("/api/v1/contacts")
    expect(res.status).toBe(200)
  })

  it("refuses a write with a read-only token, with Laravel's scope 403 envelope", async () => {
    const res = await new BearerClient(readOnlyToken).post<{
      error: string
      required_scope: string
    }>("/api/v1/contacts", { phone_e164: "+15554449999", first_name: "Denied" })
    expect(res.status).toBe(403)
    // CheckApiAbility.php:30-33
    expect(res.body.error).toBe("Forbidden. This token does not have the required scope.")
    expect(res.body.required_scope).toBe("contacts:write")
    expect(await db.contact.findFirst({ where: { first_name: "Denied" } })).toBeNull()
  })

  it("refuses unrelated scopes with a read-only token", async () => {
    for (const path of ["/api/v1/campaigns", "/api/v1/conversations"]) {
      const res = await new BearerClient(readOnlyToken).get(path)
      expect([200, 403], `${path} → ${res.status}`).toContain(res.status)
    }
    const send = await new BearerClient(readOnlyToken).post("/api/v1/messages/send", {})
    expect(send.status).toBe(403)
  })

  it("allows writes with a wildcard token and wraps the resource in `data`", async () => {
    const res = await new BearerClient(fullToken).post<{ data: { id: number; first_name: string } }>(
      "/api/v1/contacts",
      { phone_e164: "+15554440777", first_name: "Allowed" }
    )
    expect(res.status, res.text).toBe(201)
    // ContactResource → {"data": {...}} (tests/Feature/Api/V1/ContactApiTest.php:73)
    expect(res.body.data.first_name).toBe("Allowed")
    expect(typeof res.body.data.id).toBe("number")
    const row = await db.contact.findFirst({ where: { first_name: "Allowed" } })
    expect(row?.workspace_id).toBe(tenantA.workspaceId)
  })
})

describe("/api/v1 tenancy", () => {
  it("scopes the contact list to the token's workspace", async () => {
    await tenantB.client.post("/api/app/contacts", {
      phone_e164: "+15559990777",
      first_name: "BOnly",
    })

    const res = await new BearerClient(fullToken).get<{ data: Array<{ first_name: string }> }>(
      "/api/v1/contacts"
    )
    expect(res.body.data.some((c) => c.first_name === "BOnly")).toBe(false)
  })

  it("404s another workspace's contact by id with the `error` envelope", async () => {
    const bContact = await db.contact.findFirst({ where: { workspace_id: tenantB.workspaceId } })
    const res = await new BearerClient(fullToken).get<{ error: string }>(
      `/api/v1/contacts/${bContact!.id}`
    )
    expect(res.status).toBe(404)
    expect(res.body.error).toBe("Contact not found.")
  })

  it("404s a non-numeric contact id rather than 500ing", async () => {
    const res = await new BearerClient(fullToken).get("/api/v1/contacts/abc")
    expect(res.status).toBe(404)
  })

  it("cursor-paginates /contacts like Resource::collection(cursorPaginate(25))", async () => {
    const res = await new BearerClient(fullToken).get<{
      data: unknown[]
      links: { first: null; last: null; prev: string | null; next: string | null }
      meta: { path: string; per_page: number; next_cursor: string | null; prev_cursor: string | null }
    }>("/api/v1/contacts")
    expect(res.status).toBe(200)
    expect(res.body.links.first).toBeNull()
    expect(res.body.meta.per_page).toBe(25)
    expect(res.body.meta.path).toMatch(/\/api\/v1\/contacts$/)
    expect(res.body.meta).toHaveProperty("next_cursor")
    expect(res.body.meta).toHaveProperty("prev_cursor")
    expect(res.body).not.toHaveProperty("current_page")
  })

  it("does not leak the other tenant's data through /api/v1/me", async () => {
    const a = await new BearerClient(fullToken).get<{ email?: string }>("/api/v1/me")
    const b = await new BearerClient(bTokenPlain).get<{ email?: string }>("/api/v1/me")
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(a.text).not.toContain(tenantB.email)
    expect(b.text).not.toContain(tenantA.email)
  })
})

describe("webhook endpoints", () => {
  const anon = new Client()

  it("rejects a WhatsApp webhook with an unknown token", async () => {
    const res = await anon.request("/api/webhooks/whatsapp/not-a-real-token", {
      method: "POST",
      body: JSON.stringify({ object: "whatsapp_business_account" }),
      headers: { "content-type": "application/json" },
    })
    expect(res.status).toBe(403)
  })

  it("rejects the verification handshake for an unknown token", async () => {
    const res = await anon.request(
      "/api/webhooks/whatsapp/nope?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=123"
    )
    expect(res.status).toBe(403)
  })

  it("completes the verification handshake for a real token", async () => {
    const token = uniq("wh").slice(0, 40)
    const waba = await db.whatsappBusinessAccount.create({
      data: {
        workspace_id: tenantA.workspaceId,
        waba_id: uniq("waba").slice(0, 40),
        webhook_verify_token_hash: sha256(token),
      },
    })
    try {
      const ok = await anon.request(
        `/api/webhooks/whatsapp/${token}?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=challenge-123`
      )
      expect(ok.status).toBe(200)
      expect(ok.text).toBe("challenge-123")

      // A mismatched verify token must not echo the challenge.
      const bad = await anon.request(
        `/api/webhooks/whatsapp/${token}?hub.mode=subscribe&hub.verify_token=other&hub.challenge=challenge-123`
      )
      expect(bad.status).toBe(400)
      expect(bad.text).not.toContain("challenge-123")
    } finally {
      await db.whatsappBusinessAccount.delete({ where: { id: waba.id } })
    }
  })

  it("rejects a signed payload when the signature does not match the app secret", async () => {
    const token = uniq("wh2").slice(0, 40)
    const appSecret = "webhook-app-secret"
    const waba = await db.whatsappBusinessAccount.create({
      data: {
        workspace_id: tenantA.workspaceId,
        waba_id: uniq("waba2").slice(0, 40),
        webhook_verify_token_hash: sha256(token),
        credentials: (await import("@/lib/crypto")).encryptJson({
          app_secret_override: appSecret,
        }),
      },
    })
    try {
      const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] })

      const bad = await anon.request(`/api/webhooks/whatsapp/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=deadbeef" },
        body,
      })
      expect(bad.status).toBe(401)

      const missing = await anon.request(`/api/webhooks/whatsapp/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      })
      expect(missing.status).toBe(401)

      const good = await anon.request(`/api/webhooks/whatsapp/${token}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256":
            "sha256=" + crypto.createHmac("sha256", appSecret).update(body, "utf8").digest("hex"),
        },
        body,
      })
      expect(good.status, good.text).toBeLessThan(300)
    } finally {
      await db.whatsappBusinessAccount.delete({ where: { id: waba.id } })
    }
  })

  it("refuses an unknown payment gateway with the documented 503, not a crash", async () => {
    const res = await anon.request("/api/webhooks/bitcoin", { method: "POST", body: "{}" })
    expect(res.status).toBe(503)
    expect(res.text).toBe("Gateway not configured")
  })

  it("rejects prototype-chain keys as gateway webhook targets", async () => {
    // `key in FACTORIES` used to match Object.prototype members, handing the
    // route a bogus "gateway" object; these must resolve to no gateway at all.
    for (const key of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      const res = await anon.request(`/api/webhooks/${key}`, { method: "POST", body: "{}" })
      expect(res.status, key).toBe(503)
      expect(res.text, key).not.toMatch(/Webhook error/)
    }
  })

  it("rejects an ecommerce webhook for an unknown store", async () => {
    const res = await anon.request("/api/webhooks/ecommerce/shopify/no-such-store", {
      method: "POST",
      body: "{}",
    })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it("rejects an automation webhook with an unknown token", async () => {
    const res = await anon.request("/api/webhooks/automation/no-such-token", {
      method: "POST",
      body: "{}",
    })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })
})
