import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, SEED } from "../helpers/db"

/**
 * Admin payment-gateway configuration (PaymentGatewayConfigController parity):
 * separate test/live credential sets, masked secrets on read, the enable
 * guard, and the `enabled` flag actually gating what tenants can pay with.
 *
 * Uses the `tap` gateway because it only needs a secret key and makes no API
 * call until a checkout is started. The row is restored afterwards.
 */

const GATEWAY = "tap"
const ENDPOINT = `/api/admin/payment-gateways/${GATEWAY}`
const TEST_SECRET = `sk_test_${"a".repeat(24)}`
const LIVE_SECRET = `sk_live_${"b".repeat(24)}`

let a: TestTenant
let admin: Client
let original: { enabled: boolean; test_mode: boolean; credentials: string | null } | null

type GatewayShow = {
  gateway: string
  enabled: boolean
  test_mode: boolean
  configured: boolean
  configured_test: boolean
  configured_live: boolean
  webhook_url: string
  fields: { key: string; label: string; secret: boolean; hint: string | null }[]
  credentials: { test: Record<string, string>; live: Record<string, string> }
}

beforeAll(async () => {
  a = await createTenant("bill-gw")
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)

  const row = await db.paymentGatewayConfig.findUnique({ where: { gateway: GATEWAY } })
  original = row ? { enabled: row.enabled, test_mode: row.test_mode, credentials: row.credentials } : null
  await db.paymentGatewayConfig.deleteMany({ where: { gateway: GATEWAY } })
}, 60_000)

afterAll(async () => {
  await db.paymentGatewayConfig.deleteMany({ where: { gateway: GATEWAY } })
  if (original) {
    await db.paymentGatewayConfig.create({ data: { gateway: GATEWAY, ...original } })
  }
  await a?.destroy()
})

async function tenantSees(): Promise<boolean> {
  const res = await a.client.get<{ gateways?: { key: string; configured: boolean }[] }>(
    "/api/app/billing/gateways"
  )
  expect(res.status).toBe(200)
  const list = Array.isArray(res.body) ? res.body : (res.body.gateways ?? [])
  return list.find((g: { key: string }) => g.key === GATEWAY)?.configured === true
}

describe("admin gateway config — test/live credential sets", () => {
  it("refuses to enable a gateway that has no secret for the active mode", async () => {
    const res = await admin.put<{ message: string; errors?: Record<string, string[]> }>(ENDPOINT, {
      enabled: true,
      test_mode: true,
    })
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/secret key is required/i)
    expect(Object.keys(res.body.errors ?? {})[0]).toContain(".test.")
  })

  it("stores test and live secrets separately and masks them on read", async () => {
    const put = await admin.put<{ configured: boolean }>(ENDPOINT, {
      test_mode: true,
      credentials: { test: { secret_key: TEST_SECRET }, live: { secret_key: LIVE_SECRET } },
    })
    expect(put.status).toBe(200)

    const show = await admin.get<GatewayShow>(ENDPOINT)
    expect(show.status).toBe(200)
    expect(show.body.configured_test).toBe(true)
    expect(show.body.configured_live).toBe(true)
    expect(show.body.credentials.test.secret_key).toMatch(/^•+$/)
    expect(show.body.credentials.live.secret_key).toMatch(/^•+$/)
    expect(show.text).not.toContain(TEST_SECRET)
    expect(show.text).not.toContain(LIVE_SECRET)
    expect(show.body.webhook_url).toMatch(new RegExp(`/api/webhooks/${GATEWAY}$`))
    expect(show.body.fields.every((f) => typeof f.hint === "string")).toBe(true)
  })

  it("keeps the stored secret when the masked placeholder is sent back", async () => {
    const res = await admin.put(ENDPOINT, {
      credentials: { test: { secret_key: "••••••••" }, live: { secret_key: "" } },
    })
    expect(res.status).toBe(200)
    const show = await admin.get<GatewayShow>(ENDPOINT)
    expect(show.body.configured_test).toBe(true)
    expect(show.body.configured_live).toBe(true)
  })

  it("enable guard follows the mode switch: a live-only row cannot run in test mode", async () => {
    await db.paymentGatewayConfig.deleteMany({ where: { gateway: GATEWAY } })
    const liveOnly = await admin.put(ENDPOINT, {
      test_mode: false,
      credentials: { live: { secret_key: LIVE_SECRET } },
    })
    expect(liveOnly.status).toBe(200)

    const enableLive = await admin.put<{ configured: boolean; enabled: boolean }>(ENDPOINT, {
      enabled: true,
      test_mode: false,
    })
    expect(enableLive.status).toBe(200)
    expect(enableLive.body.enabled).toBe(true)
    expect(enableLive.body.configured).toBe(true)

    const flipToTest = await admin.put<{ message: string }>(ENDPOINT, { test_mode: true })
    expect(flipToTest.status).toBe(422)
    expect(flipToTest.body.message).toMatch(/secret key is required/i)
  })
})

describe("admin gateway config — the enabled flag gates tenants", () => {
  it("a disabled gateway is not selectable at checkout and its webhook answers 503", async () => {
    await db.paymentGatewayConfig.deleteMany({ where: { gateway: GATEWAY } })
    const res = await admin.put(ENDPOINT, {
      enabled: false,
      test_mode: true,
      credentials: { test: { secret_key: TEST_SECRET } },
    })
    expect(res.status).toBe(200)

    expect(await tenantSees()).toBe(false)

    const checkout = await a.client.post<{ message: string }>("/api/app/checkout", {
      plan_id: (await db.plan.findFirstOrThrow({ where: { enabled: true } })).id,
      billing_cycle: "month",
      gateway: GATEWAY,
    })
    expect(checkout.status).toBe(422)
    expect(checkout.body.message).toMatch(/not configured/i)

    const hook = await new Client().raw(`/api/webhooks/${GATEWAY}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "chg_x", status: "CAPTURED" }),
    })
    expect(hook.status).toBe(503)
  })

  it("an enabled + configured gateway is offered to tenants and its webhook enforces the signature", async () => {
    const res = await admin.put<{ configured: boolean }>(ENDPOINT, { enabled: true, test_mode: true })
    expect(res.status).toBe(200)
    expect(res.body.configured).toBe(true)

    expect(await tenantSees()).toBe(true)

    // Tap's hashstring is mandatory: an unsigned CAPTURED charge must be rejected.
    const hook = await new Client().raw(`/api/webhooks/${GATEWAY}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "chg_forged", status: "CAPTURED", amount: 1, currency: "USD" }),
    })
    expect(hook.status).toBe(401)
  })

  it("legacy flat credential rows are still readable as the active mode's set", async () => {
    const { encryptJson } = await import("@/lib/crypto")
    await db.paymentGatewayConfig.update({
      where: { gateway: GATEWAY },
      data: { enabled: true, test_mode: true, credentials: encryptJson({ secret_key: TEST_SECRET }) },
    })
    const show = await admin.get<GatewayShow>(ENDPOINT)
    expect(show.body.configured_test).toBe(true)
    expect(show.body.configured_live).toBe(false)
    expect(show.body.configured).toBe(true)
    expect(await tenantSees()).toBe(true)
  })
})
