import crypto from "node:crypto"
import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"
import { Client } from "../helpers/http"
import { processEcommerceWebhook } from "@/modules/ecommerce/services/webhook-processor"
import { pruneProducts, upsertProduct } from "@/modules/ecommerce/services/persistence"

/**
 * Inbound ecommerce webhooks + the DB-side rules the sync/webhook jobs rely on:
 *  - token / signature gating and idempotency of POST /api/webhooks/ecommerce/…
 *  - contact upserts from a webhook never blank fields the payload lacks
 *  - product upserts stamp last_seen_at; prune removes only rows not seen this run
 *  - a failing connection test answers 422 with the platform message
 *
 * Uses a WooCommerce store: its webhook path needs no credential decryption and
 * signs with the per-store webhook secret, so nothing here touches the network
 * except the (deliberately unreachable) connection test.
 */

let a: TestTenant
let storeId: number
let storeUuid: string
const SECRET = uniq("whsec").slice(0, 40)
const anon = new Client()

function wooOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 5001,
    number: "5001",
    status: "processing",
    currency: "USD",
    total: "42.00",
    date_created: "2026-04-01T09:00:00",
    billing: { email: "", phone: "+15550001111", first_name: "", last_name: "" },
    line_items: [{ name: "Mug", quantity: 1, price: 42 }],
    ...overrides,
  }
}

function sign(body: string): string {
  return crypto.createHmac("sha256", SECRET).update(body).digest("base64")
}

async function postWebhook(body: unknown, opts: { token?: string; headers?: Record<string, string> } = {}) {
  const raw = JSON.stringify(body)
  const token = opts.token ?? SECRET
  return anon.request<{ status: string }>(
    `/api/webhooks/ecommerce/woocommerce/${storeUuid}?token=${encodeURIComponent(token)}`,
    { method: "POST", headers: { "content-type": "application/json", ...(opts.headers ?? {}) }, body: raw }
  )
}

beforeAll(async () => {
  a = await createTenant("ecom-wh")
  const store = await db.ecommerceStore.create({
    data: {
      workspace_id: a.workspaceId,
      uuid: crypto.randomUUID(),
      platform: "woocommerce",
      name: "Woo Test",
      domain: "https://shop.invalid",
      credentials: "not-used-by-the-woo-webhook-path",
      webhook_secret: SECRET,
      status: "connected",
    },
  })
  storeId = store.id
  storeUuid = store.uuid!
}, 60_000)

afterAll(async () => {
  if (!a) return
  await db.inboundWebhookEvent.deleteMany({ where: { provider: { startsWith: `ecom_woocommerce_${storeId}` } } })
  await db.ecommerceStore.deleteMany({ where: { workspace_id: a.workspaceId } })
  await a.destroy()
})

describe("POST /api/webhooks/ecommerce/{platform}/{store}", () => {
  it("rejects a wrong token, an unknown store and a bad signature", async () => {
    expect((await postWebhook(wooOrder(), { token: "nope" })).status).toBe(403)
    expect(
      (
        await anon.request(`/api/webhooks/ecommerce/woocommerce/${crypto.randomUUID()}?token=${SECRET}`, {
          method: "POST",
          body: "{}",
        })
      ).status
    ).toBe(403)

    const res = await postWebhook(wooOrder(), {
      headers: { "x-wc-webhook-topic": "order.created", "x-wc-webhook-signature": sign("something else") },
    })
    expect(res.status).toBe(401)
  })

  it("ignores a delivery without a topic", async () => {
    const res = await postWebhook(wooOrder())
    expect(res.status).toBe(200)
    expect(res.body.status).toBe("ignored")
  })

  it("accepts a signed delivery once and reports the retry as a duplicate", async () => {
    const body = wooOrder({ id: 5002, number: "5002" })
    const raw = JSON.stringify(body)
    const deliveryId = uniq("wc-delivery")
    const headers = {
      "x-wc-webhook-topic": "order.created",
      "x-wc-webhook-id": deliveryId,
      "x-wc-webhook-signature": sign(raw),
    }

    const first = await postWebhook(body, { headers })
    expect(first.status).toBe(200)
    expect(first.body.status).toBe("ok")

    const again = await postWebhook(body, { headers })
    expect(again.status).toBe(200)
    expect(again.body.status).toBe("duplicate")

    const seen = await db.inboundWebhookEvent.findFirst({
      where: { provider: `ecom_woocommerce_${storeId}`.slice(0, 32), event_id: `order.created_${deliveryId}` },
    })
    expect(seen, "the dedupe row is keyed by topic + delivery id").toBeTruthy()
  })
})

describe("webhook processor — contact fields", () => {
  it("never blanks an existing contact's email/name when the order only carries a phone", async () => {
    const phone = "+15550001111"
    const existing = await db.contact.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: a.workspaceId,
        phone_e164: phone,
        email: "keep-me@example.com",
        first_name: "Keep",
        last_name: "Me",
      },
    })

    await processEcommerceWebhook(storeId, "order.created", wooOrder({ id: 5003, number: "5003" }))

    const after = await db.contact.findUnique({ where: { id: existing.id } })
    expect(after?.email).toBe("keep-me@example.com")
    expect(after?.first_name).toBe("Keep")
    expect(after?.last_name).toBe("Me")
    expect(after?.deleted_at).toBeNull()

    const order = await db.ecommerceOrder.findFirst({ where: { store_id: storeId, external_order_id: "5003" } })
    expect(order?.contact_id).toBe(existing.id)
    expect(
      await db.contact.count({ where: { workspace_id: a.workspaceId, phone_e164: phone } }),
      "matched by phone — no duplicate contact"
    ).toBe(1)
  })

  it("stamps last_seen_at on a product.updated delivery", async () => {
    await processEcommerceWebhook(storeId, "product.updated", {
      id: 777,
      name: "Webhook Mug",
      price: "9.00",
      stock_quantity: 3,
      status: "publish",
    })
    const product = await db.ecommerceProduct.findFirst({ where: { store_id: storeId, external_id: "777" } })
    expect(product?.name).toBe("Webhook Mug")
    expect(product?.inventory_quantity).toBe(3)
    expect(product?.last_seen_at).toBeInstanceOf(Date)
  })
})

describe("product persistence — last_seen_at + prune", () => {
  const store = () => ({ id: storeId, workspace_id: a.workspaceId })
  const product = (external_id: string, extra: Partial<Parameters<typeof upsertProduct>[1]> = {}) => ({
    external_id,
    platform: "woocommerce",
    name: `P ${external_id}`,
    sku: null,
    price: 1,
    inventory_quantity: 5,
    status: "publish",
    image_url: null,
    raw: {},
    ...extra,
  })

  it("full sync overwrites with null, webhook mode keeps the known value", async () => {
    await upsertProduct(store(), product("900"), { mode: "sync" })
    await upsertProduct(store(), product("900", { inventory_quantity: null }), { mode: "webhook" })
    expect((await db.ecommerceProduct.findFirst({ where: { store_id: storeId, external_id: "900" } }))?.inventory_quantity).toBe(5)

    await upsertProduct(store(), product("900", { inventory_quantity: null }), { mode: "sync" })
    expect((await db.ecommerceProduct.findFirst({ where: { store_id: storeId, external_id: "900" } }))?.inventory_quantity).toBeNull()
  })

  it("prunes only rows not seen since the run started, and never when the run saw nothing", async () => {
    const runStartedAt = new Date(Math.floor(Date.now() / 1000) * 1000)
    await db.ecommerceProduct.updateMany({
      where: { store_id: storeId, external_id: { in: ["900", "777"] } },
      data: { last_seen_at: new Date(runStartedAt.getTime() - 86_400_000) },
    })
    await upsertProduct(store(), product("901"), { mode: "sync", seenAt: new Date(runStartedAt.getTime() + 1000) })

    expect(await pruneProducts(storeId, runStartedAt, 0), "seen=0 must not prune").toBe(0)
    expect(await db.ecommerceProduct.count({ where: { store_id: storeId } })).toBe(3)

    expect(await pruneProducts(storeId, runStartedAt, 1)).toBe(2)
    const left = await db.ecommerceProduct.findMany({ where: { store_id: storeId }, select: { external_id: true } })
    expect(left.map((p) => p.external_id)).toEqual(["901"])
  })

  it("keeps the catalog scoped: another store's rows are untouched by the prune", async () => {
    const other = await db.ecommerceStore.create({
      data: {
        workspace_id: a.workspaceId,
        uuid: crypto.randomUUID(),
        platform: "woocommerce",
        name: "Other",
        domain: "https://other.invalid",
        credentials: "x",
        webhook_secret: uniq("ws").slice(0, 40),
        status: "connected",
      },
    })
    await upsertProduct({ id: other.id, workspace_id: a.workspaceId }, product("1"), { mode: "sync", seenAt: new Date(0) })
    expect(await pruneProducts(storeId, new Date(), 1)).toBeGreaterThanOrEqual(0)
    expect(await db.ecommerceProduct.count({ where: { store_id: other.id } })).toBe(1)
  })
})

describe("store connection test", () => {
  it("answers 422 with the platform message when the test fails, and records it on the store", async () => {
    const res = await a.client.post<{ message: string; last_test_status: string }>(
      `/api/app/ecommerce/stores/${storeUuid}/test`
    )
    expect(res.status).toBe(422)
    expect(res.body.message).toBeTruthy()
    expect(res.body.last_test_status).toBe("fail")

    const store = await db.ecommerceStore.findUnique({ where: { id: storeId } })
    expect(store?.status).toBe("error")
    expect(store?.last_test_message).toBeTruthy()
  }, 60_000)

  it("reports 'started' (not completed) when a sync is queued", async () => {
    const res = await a.client.post<{ message: string }>(`/api/app/ecommerce/stores/${storeUuid}/sync`)
    expect(res.status).toBe(200)
    expect(res.body.message).toMatch(/started/i)
  })

  it("searches orders by the customer's phone as well as the order number", async () => {
    const byPhone = await a.client.get<{ data: Array<{ number: string }> }>(
      `/api/app/ecommerce/orders?search=${encodeURIComponent("5550001111")}`
    )
    expect(byPhone.status).toBe(200)
    expect(byPhone.body.data.map((o) => o.number)).toContain("5003")

    const byNumber = await a.client.get<{ data: Array<{ number: string }> }>("/api/app/ecommerce/orders?search=5003")
    expect(byNumber.body.data.map((o) => o.number)).toEqual(["5003"])
  })
})
