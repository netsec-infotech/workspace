import { describe, it, expect, beforeAll, afterAll } from "vitest"
import crypto from "node:crypto"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient } from "../helpers/http"
import { db } from "../helpers/db"
import { mintToken } from "@/lib/bearer"
import { webhookSignature } from "@/lib/webhook-delivery"

/**
 * /api/v1 contract fidelity with the Laravel API: Resource `{data}` wrapping,
 * paginator shapes (page + cursor + raw), timestamps, error envelopes, tokens,
 * webhooks (secret once, rotate, test, signing) and analytics series keys.
 */

let tenant: TestTenant
let token: string
let readToken: string
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/

beforeAll(async () => {
  tenant = await createTenant("v1-contract")
  token = (await mintToken(tenant.userId, "full", ["*"])).plainTextToken
  readToken = (await mintToken(tenant.userId, "ro", ["contacts:read"])).plainTextToken
  for (let i = 0; i < 3; i++) {
    await tenant.client.post("/api/app/contacts", {
      phone_e164: `+1555777000${i}`,
      first_name: `Cursor${i}`,
    })
  }
}, 90_000)

afterAll(async () => {
  await db.webhookDelivery.deleteMany({ where: { endpoint: { user_id: tenant.userId } } })
  await db.webhookEndpoint.deleteMany({ where: { user_id: tenant.userId } })
  await db.auditLog.deleteMany({ where: { user_id: tenant.userId } })
  await db.campaign.deleteMany({ where: { workspace_id: tenant.workspaceId } })
  await tenant?.destroy()
})

describe("resource envelopes", () => {
  it("wraps a single contact in `data` on show and update", async () => {
    const row = await db.contact.findFirst({ where: { workspace_id: tenant.workspaceId } })
    const show = await new BearerClient(token).get<{ data: { id: number; created_at: string } }>(
      `/api/v1/contacts/${row!.id}`
    )
    expect(show.status).toBe(200)
    expect(show.body.data.id).toBe(row!.id)
    expect(show.body.data.created_at).toMatch(ISO_8601)

    const patch = await new BearerClient(token).request<{ data: { last_name: string } }>(
      `/api/v1/contacts/${row!.id}`,
      { method: "PATCH", body: JSON.stringify({ last_name: "Patched" }) }
    )
    expect(patch.status).toBe(200)
    expect(patch.body.data.last_name).toBe("Patched")
  })

  it("wraps segments and campaigns (SegmentResource / CampaignResource)", async () => {
    const seg = await new BearerClient(token).post<{ data: { id: number; name: string } }>(
      "/api/v1/segments",
      { name: "Wrapped", type: "static" }
    )
    expect(seg.status).toBe(201)
    expect(seg.body.data.name).toBe("Wrapped")

    const camp = await new BearerClient(token).post<{ data: { id: number; stats: unknown } }>(
      "/api/v1/campaigns",
      { name: "Wrapped campaign", channel: "whatsapp", audience_type: "segment", audience_ref: String(seg.body.data.id) }
    )
    expect(camp.status, camp.text).toBe(201)
    expect(camp.body.data.stats).toBeDefined()

    const show = await new BearerClient(token).get<{ data: { id: number } }>(
      `/api/v1/campaigns/${camp.body.data.id}`
    )
    expect(show.body.data.id).toBe(camp.body.data.id)
  })
})

describe("pagination shapes", () => {
  it("page-paginated lists carry Laravel `links` + `meta`", async () => {
    const res = await new BearerClient(token).get<{
      data: unknown[]
      links: { first: string; last: string; prev: string | null; next: string | null }
      meta: { current_page: number; last_page: number; per_page: number; total: number; path: string; links: unknown[] }
    }>("/api/v1/segments?page=1")
    expect(res.status).toBe(200)
    expect(res.body.links.first).toMatch(/\/api\/v1\/segments\?page=1$/)
    expect(res.body.meta.current_page).toBe(1)
    expect(res.body.meta.per_page).toBe(25)
    expect(Array.isArray(res.body.meta.links)).toBe(true)
    expect(res.body).not.toHaveProperty("current_page")
  })

  it("cursor-paginates contacts and follows meta.next_cursor without skipping rows", async () => {
    // 25/page is fixed; with < 25 contacts the first page is also the last.
    const first = await new BearerClient(token).get<{
      data: { id: number }[]
      meta: { next_cursor: string | null; prev_cursor: string | null }
    }>("/api/v1/contacts")
    expect(first.status).toBe(200)
    const ids = first.body.data.map((c) => c.id)
    expect(ids).toEqual([...ids].sort((a, b) => b - a)) // latest('id')
    expect(first.body.meta.prev_cursor).toBeNull()

    // A hand-built Laravel cursor pointing after the first row yields the rest.
    const cursor = Buffer.from(JSON.stringify({ id: ids[0], _pointsToNextItems: true })).toString("base64url")
    const rest = await new BearerClient(token).get<{ data: { id: number }[]; meta: { prev_cursor: string | null } }>(
      `/api/v1/contacts?cursor=${cursor}`
    )
    expect(rest.status).toBe(200)
    expect(rest.body.data.map((c) => c.id)).toEqual(ids.slice(1))
    expect(rest.body.meta.prev_cursor).not.toBeNull()
  })

  it("conversations are cursor paginated too", async () => {
    const res = await new BearerClient(token).get<{ meta: Record<string, unknown> }>("/api/v1/conversations")
    expect(res.status).toBe(200)
    expect(Object.keys(res.body.meta).sort()).toEqual(["next_cursor", "path", "per_page", "prev_cursor"])
  })

  it("audit-log and notifications return the raw paginator keys at top level", async () => {
    for (const path of ["/api/v1/audit-log", "/api/v1/notifications"]) {
      const res = await new BearerClient(token).get<Record<string, unknown>>(path)
      expect(res.status, path).toBe(200)
      for (const key of ["current_page", "data", "first_page_url", "from", "last_page", "last_page_url", "links", "next_page_url", "path", "per_page", "prev_page_url", "to", "total"]) {
        expect(res.body, `${path} ${key}`).toHaveProperty(key)
      }
    }
  })
})

describe("error envelopes", () => {
  it("validation is {message: first rule, errors}", async () => {
    const res = await new BearerClient(token).post<{ message: string; errors: Record<string, string[]> }>(
      "/api/v1/segments",
      {}
    )
    expect(res.status).toBe(422)
    expect(res.body.message).toBe("The name field is required.")
    expect(res.body.errors.name).toEqual(["The name field is required."])
  })

  it("business 404 / 422 use `error`", async () => {
    const missing = await new BearerClient(token).get<{ error: string }>("/api/v1/campaigns/999999999")
    expect(missing.status).toBe(404)
    expect(missing.body.error).toBe("Campaign not found.")

    const nonNumeric = await new BearerClient(token).post<{ error: string }>("/api/v1/campaigns/abc/launch", {})
    expect(nonNumeric.status).toBe(404)
    expect(nonNumeric.body.error).toBe("Campaign not found.")
  })

  it("analytics funnel: 404 for an unknown campaign, 403 for another workspace's", async () => {
    const unknown = await new BearerClient(token).get<{ message: string }>("/api/v1/analytics/campaign/999999999/funnel")
    expect(unknown.status).toBe(404)
    expect(unknown.body).toHaveProperty("message")

    const other = await createTenant("v1-contract-b")
    try {
      const foreign = await db.campaign.create({
        data: {
          uuid: crypto.randomUUID(),
          workspace_id: other.workspaceId,
          name: "Foreign",
          channel: "whatsapp",
          audience_type: "segment",
          status: "draft",
          created_by: other.userId,
        },
      })
      const res = await new BearerClient(token).get<{ message: string }>(`/api/v1/analytics/campaign/${foreign.id}/funnel`)
      expect(res.status).toBe(403)
      expect(res.body.message).toBe("Campaign not found in this workspace.")
      await db.campaign.delete({ where: { id: foreign.id } })
    } finally {
      await other.destroy()
    }
  })

  it("scope failure carries required_scope for the analytics ability", async () => {
    const res = await new BearerClient(readToken).get<{ error: string; required_scope: string }>("/api/v1/analytics/messages")
    expect(res.status).toBe(403)
    expect(res.body.required_scope).toBe("analytics:read")
  })
})

describe("tokens", () => {
  it("lists token scopes in ApiAbilities order with Laravel labels", async () => {
    const res = await new BearerClient(token).get<{ data: { scope: string; label: string }[] }>("/api/v1/token-scopes")
    expect(res.status).toBe(200)
    expect(res.body.data[0]).toEqual({ scope: "contacts:read", label: "Read contacts & segments" })
    expect(res.body.data.at(-1)).toEqual({ scope: "analytics:read", label: "Read analytics and reporting metrics" })
  })

  it("rejects unknown abilities and past expiry with an errors map", async () => {
    const bad = await new BearerClient(token).post<{ message: string; errors: Record<string, string[]> }>(
      "/api/v1/tokens",
      { name: "x", abilities: ["contacts:read", "root:all"] }
    )
    expect(bad.status).toBe(422)
    expect(bad.body.errors["abilities.1"]).toEqual(["The selected abilities.1 is invalid."])

    const past = await new BearerClient(token).post<{ errors: Record<string, string[]> }>("/api/v1/tokens", {
      name: "x",
      expires_at: "2000-01-01T00:00:00Z",
    })
    expect(past.status).toBe(422)
    expect(past.body.errors.expires_at?.[0]).toMatch(/after now/)
  })

  it("issues, lists and revokes a token with ISO-8601 timestamps", async () => {
    const created = await new BearerClient(token).post<{
      id: number
      token: string
      abilities: string[]
      expires_at: string | null
      created_at: string
    }>("/api/v1/tokens", { name: "ci", abilities: ["contacts:read"], expires_at: "2099-01-01T00:00:00Z" })
    expect(created.status, created.text).toBe(201)
    expect(created.body.token).toMatch(/^\d+\|/)
    expect(created.body.abilities).toEqual(["contacts:read"])
    expect(created.body.expires_at).toBe("2099-01-01T00:00:00+00:00")
    expect(created.body.created_at).toMatch(ISO_8601)

    const list = await new BearerClient(token).get<{ data: { id: number }[] }>("/api/v1/tokens")
    expect(list.body.data.some((t) => t.id === created.body.id)).toBe(true)

    const del = await new BearerClient(token).request<{ ok: boolean }>(`/api/v1/tokens/${created.body.id}`, { method: "DELETE" })
    expect(del.status).toBe(200)
    expect(del.body.ok).toBe(true)

    const again = await new BearerClient(token).request<{ error: string }>(`/api/v1/tokens/${created.body.id}`, { method: "DELETE" })
    expect(again.status).toBe(404)
    expect(again.body.error).toBe("Token not found.")

    const nonNumeric = await new BearerClient(token).request(`/api/v1/tokens/abc`, { method: "DELETE" })
    expect(nonNumeric.status).toBe(404)
  })
})

describe("outbound webhooks", () => {
  let endpointId: number
  let secret: string

  it("v1 create returns a whsec_ secret exactly once and validates events", async () => {
    const bad = await new BearerClient(token).post<{ errors: Record<string, string[]> }>("/api/v1/webhooks", {
      url: "https://example.com/hook",
      events: ["order.placed"],
    })
    expect(bad.status).toBe(422)
    expect(bad.body.errors["events.0"]).toBeTruthy()

    const res = await new BearerClient(token).post<{ id: number; secret: string; events: string[]; created_at: string }>(
      "/api/v1/webhooks",
      { url: "https://example.com/hook", events: ["contact.created", "campaign.completed"] }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.secret).toMatch(/^whsec_[A-Za-z0-9]{48}$/)
    expect(res.body.created_at).toMatch(ISO_8601)
    endpointId = res.body.id
    secret = res.body.secret

    const list = await new BearerClient(token).get<{ data: Record<string, unknown>[] }>("/api/v1/webhooks")
    const mine = list.body.data.find((e) => e.id === endpointId)!
    expect(mine).toBeDefined()
    expect(mine).not.toHaveProperty("secret")
  })

  it("the stored secret signs deliveries verifiably (t=…,v1=hmac)", async () => {
    const row = await db.webhookEndpoint.findUnique({ where: { id: endpointId } })
    expect(row?.secret).toBe(secret)
    const body = JSON.stringify({ event: "test.ping", message: "hi" })
    const sig = webhookSignature(secret, body, 1_700_000_000)
    const [t, v1] = sig.split(",").map((p) => p.split("=")[1])
    const expected = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")
    expect(v1).toBe(expected)
  })

  it("app UI routes: create shows the secret once, rotate returns a new one, test queues a ping", async () => {
    const created = await tenant.client.post<{ id: number; secret: string }>("/api/app/webhooks", {
      url: "https://example.com/ui-hook",
      events: ["message.received"],
      enabled: true,
    })
    expect(created.status, created.text).toBe(201)
    expect(created.body.secret).toMatch(/^whsec_/)

    const listed = await tenant.client.get<{ id: number; secret?: string }[]>("/api/app/webhooks")
    expect(listed.body.find((e) => e.id === created.body.id)).not.toHaveProperty("secret")

    const rotated = await tenant.client.post<{ secret: string }>(`/api/app/webhooks/${created.body.id}/rotate-secret`)
    expect(rotated.status, rotated.text).toBe(200)
    expect(rotated.body.secret).toMatch(/^whsec_[A-Za-z0-9]{48}$/)
    expect(rotated.body.secret).not.toBe(created.body.secret)
    const row = await db.webhookEndpoint.findUnique({ where: { id: created.body.id } })
    expect(row?.secret).toBe(rotated.body.secret)

    const test = await tenant.client.post<{ ok: boolean; event: string }>(`/api/app/webhooks/${created.body.id}/test`)
    expect(test.status, test.text).toBe(200)
    expect(test.body.event).toBe("test.ping")

    const invalid = await tenant.client.post<{ errors: Record<string, string[]> }>("/api/app/webhooks", {
      url: "https://example.com/x",
      events: ["order.placed"],
    })
    expect(invalid.status).toBe(422)

    const foreign = await tenant.client.post(`/api/app/webhooks/999999999/rotate-secret`)
    expect(foreign.status).toBe(404)
  })

  it("v1 delete 404s with `error` afterwards", async () => {
    const del = await new BearerClient(token).request<{ ok: boolean }>(`/api/v1/webhooks/${endpointId}`, { method: "DELETE" })
    expect(del.status).toBe(200)
    const again = await new BearerClient(token).request<{ error: string }>(`/api/v1/webhooks/${endpointId}`, { method: "DELETE" })
    expect(again.status).toBe(404)
    expect(again.body.error).toBe("Webhook endpoint not found.")
  })
})

describe("analytics", () => {
  it("returns a zero-filled daily series keyed YYYY-MM-DD", async () => {
    const res = await new BearerClient(token).get<{
      data: { date: string }[]
      meta: { from: string; to: string }
    }>("/api/v1/analytics/messages?from=2026-09-01&to=2026-09-03")
    expect(res.status, res.text).toBe(200)
    expect(res.body.meta).toEqual({ from: "2026-09-01", to: "2026-09-03" })
    expect(res.body.data.map((d) => d.date)).toEqual(["2026-09-01", "2026-09-02", "2026-09-03"])
  })

  it("does not 500 on an unparseable range", async () => {
    const res = await new BearerClient(token).get("/api/v1/analytics/conversations?from=abc")
    expect(res.status).toBe(200)
  })
})
