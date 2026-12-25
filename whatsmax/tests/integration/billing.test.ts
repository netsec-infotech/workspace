import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, SEED } from "../helpers/db"
import { GATEWAY_KEYS } from "@/modules/billing/registry"

/**
 * Billing module — plan catalogue, checkout guards and subscription state.
 *
 * No live gateway credentials exist in the test environment, so checkout is
 * exercised for the guards that must hold *before* money moves: unknown plan,
 * unconfigured gateway, bad cycle, and a gateway key that is not registered.
 */

let a: TestTenant
let admin: Client
let planId: number
let planSlug: string

beforeAll(async () => {
  a = await createTenant("bill-a")
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)

  const plan = await db.plan.findFirst({ where: { enabled: true }, orderBy: { sort_order: "asc" } })
  if (!plan) throw new Error("Seed must provide at least one enabled plan")
  planId = plan.id
  planSlug = plan.slug
}, 60_000)

afterAll(async () => {
  await a?.destroy()
})

describe("plan catalogue", () => {
  it("serves the public pricing page", async () => {
    const res = await new Client().request("/pricing")
    expect(res.status).toBe(200)
  })

  it("lists gateways to the tenant without any secrets", async () => {
    const res = await a.client.get<Array<{ key: string; name: string; configured: boolean }>>(
      "/api/app/billing/gateways"
    )
    expect(res.status).toBe(200)
    const body = Array.isArray(res.body) ? res.body : []
    for (const entry of body) {
      expect(Object.keys(entry).sort()).toEqual(["configured", "key", "name"])
    }
    expect(res.text).not.toMatch(/secret|api_key|sk_live/i)
  })

  it("renders the tenant's subscription page", async () => {
    const res = await a.client.get("/app/subscription")
    expect(res.status).toBe(200)
  })

  it("rejects a cancel from a tenant with no subscription instead of 500ing", async () => {
    const res = await a.client.delete("/api/app/billing/subscription")
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })
})

describe("checkout guards", () => {
  it("rejects an unknown plan with 404", async () => {
    const res = await a.client.post<{ message: string }>("/api/app/checkout", {
      plan_id: 999999,
      billing_cycle: "month",
      gateway: "stripe",
    })
    expect(res.status).toBe(404)
    expect(res.body.message).toMatch(/plan not found/i)
  })

  it("rejects a disabled plan", async () => {
    const disabled = await db.plan.create({
      data: {
        name: "Disabled test plan",
        slug: `disabled-${Date.now()}`,
        price_cents: 100,
        currency_code: "USD",
        enabled: false,
      },
    })
    const res = await a.client.post("/api/app/checkout", {
      plan_id: disabled.id,
      billing_cycle: "month",
      gateway: "stripe",
    })
    expect(res.status).toBe(404)
    await db.plan.delete({ where: { id: disabled.id } })
  })

  it("rejects an unregistered gateway at validation, not at runtime", async () => {
    const res = await a.client.post("/api/app/checkout", {
      plan_id: planId,
      billing_cycle: "month",
      gateway: "bitcoin",
    })
    expect(res.status).toBe(422)
  })

  it("rejects prototype keys as gateway names", async () => {
    for (const gateway of ["constructor", "toString", "__proto__"]) {
      const res = await a.client.post("/api/app/checkout", {
        plan_id: planId,
        billing_cycle: "month",
        gateway,
      })
      expect(res.status, gateway).toBe(422)
    }
  })

  it("rejects an invalid billing cycle", async () => {
    const res = await a.client.post("/api/app/checkout", {
      plan_id: planId,
      billing_cycle: "weekly",
      gateway: "stripe",
    })
    expect(res.status).toBe(422)
  })

  it("returns a clear 422 for every registered but unconfigured gateway", async () => {
    // `payment_gateway_configs` is global, so a gateway an admin (or a sibling
    // suite) configured is legitimately past this check — assert only on the
    // ones the API itself reports as unconfigured.
    const listed = await admin.get<{ gateways: Array<{ gateway: string; configured: boolean }> }>(
      "/api/admin/payment-gateways"
    )
    const configured = new Set(
      (listed.body.gateways ?? []).filter((g) => g.configured).map((g) => g.gateway)
    )

    for (const gateway of GATEWAY_KEYS) {
      if (configured.has(gateway)) continue
      const res = await a.client.post<{ message: string }>("/api/app/checkout", {
        plan_id: planId,
        billing_cycle: "month",
        gateway,
      })
      expect(res.status, `${gateway} → ${res.status}: ${res.text.slice(0, 120)}`).toBe(422)
      expect(res.body.message, gateway).toMatch(/not configured/i)
    }
  })

  it("requires authentication", async () => {
    const res = await new Client().post("/api/app/checkout", {
      plan_id: planId,
      billing_cycle: "month",
      gateway: "stripe",
    })
    expect(res.status).toBe(401)
  })

  it("renders the checkout page for a real plan", async () => {
    const res = await a.client.get(`/app/checkout?plan=${planSlug}&cycle=month`)
    expect(res.status).toBe(200)
  })
})

describe("admin plan management", () => {
  let createdId: number
  const slug = `qa-plan-${Date.now()}`

  it("creates a plan", async () => {
    const res = await admin.post<{ id: number; slug: string }>("/api/admin/plans", {
      name: "QA Plan",
      slug,
      price_cents: 1900,
      currency_code: "USD",
      interval: "month",
      monthly_price_cents: 1900,
      yearly_price_cents: 19000,
      trial_days: 14,
      features: ["Feature A"],
      limits: { contacts: 1000 },
    })
    expect(res.status, res.text).toBeLessThan(300)
    const row = await db.plan.findFirst({ where: { slug } })
    expect(row).toBeTruthy()
    createdId = row!.id
  })

  it("rejects a duplicate slug", async () => {
    const res = await admin.post("/api/admin/plans", {
      name: "Dupe",
      slug,
      price_cents: 100,
      currency_code: "USD",
    })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it("blocks a tenant user from the admin plan API", async () => {
    const res = await a.client.post("/api/admin/plans", {
      name: "Sneaky",
      slug: `sneaky-${Date.now()}`,
      price_cents: 0,
      currency_code: "USD",
    })
    expect(res.status).toBe(401)
    expect(await db.plan.findFirst({ where: { name: "Sneaky" } })).toBeNull()
  })

  it("updates the plan", async () => {
    const res = await admin.put(`/api/admin/plans/${createdId}`, {
      name: "QA Plan renamed",
      slug,
      currency_code: "USD",
      monthly_price_cents: 2900,
      yearly_price_cents: 29000,
    })
    expect(res.status, res.text).toBeLessThan(300)
    const row = await db.plan.findUnique({ where: { id: createdId } })
    expect(row?.name).toBe("QA Plan renamed")
    expect(row?.price_cents, "price_cents mirrors the monthly price").toBe(2900)
  })

  it("rejects an update missing the required price", async () => {
    const res = await admin.put(`/api/admin/plans/${createdId}`, {
      name: "No price",
      currency_code: "USD",
    })
    expect(res.status).toBe(422)
  })

  it("404s a non-numeric plan id rather than 500ing", async () => {
    expect((await admin.put("/api/admin/plans/abc", {})).status).toBe(404)
    expect((await admin.delete("/api/admin/plans/abc")).status).toBe(404)
  })

  it("deletes the plan", async () => {
    const res = await admin.delete(`/api/admin/plans/${createdId}`)
    expect([200, 204]).toContain(res.status)
    expect(await db.plan.findUnique({ where: { id: createdId } })).toBeNull()
  })
})

describe("payment gateway configuration (admin)", () => {
  it("lists every registered gateway as a configurable form", async () => {
    const res = await admin.get<
      Array<{ gateway: string }> | { gateways: Array<{ gateway: string }> }
    >("/api/admin/payment-gateways")
    expect(res.status).toBe(200)
    const list = Array.isArray(res.body) ? res.body : (res.body.gateways ?? [])
    const keys = list.map((g) => g.gateway).sort()
    expect(keys, "every driver in the registry must be configurable in admin").toEqual(
      [...GATEWAY_KEYS].sort()
    )
  })

  it("never returns a stored secret in plaintext", async () => {
    const res = await admin.get("/api/admin/payment-gateways")
    // Field *hints* legitimately mention the "sk_test_… / sk_live_…" prefixes,
    // so only a realistic key-shaped value counts as a leak.
    expect(res.text).not.toMatch(/sk_(?:live|test)_[A-Za-z0-9]{16,}/)
  })

  it("blocks a tenant user", async () => {
    expect((await a.client.get("/api/admin/payment-gateways")).status).toBe(401)
  })
})
