import { describe, it, expect, afterEach, vi } from "vitest"
import { WooClient } from "@/modules/ecommerce/services/clients/woo"
import { StoreCredentials } from "@/modules/ecommerce/services/credentials"
import type { CanonicalProduct } from "@/modules/ecommerce/services/normalizer"
import { runProductSyncPage, type ProductSyncDeps } from "@/modules/ecommerce/services/product-sync"
import { stubFetch } from "./ecommerce-fetch-stub"

/**
 * Port of Laravel tests/Feature/Ecommerce/WooProductSyncTest.php (13 cases).
 *
 * The real WooClient + normalizer + sync-page core run against a stubbed `fetch`
 * (Http::fake equivalent — no network). The catalog table and the queue are
 * in-memory stand-ins wired through runProductSyncPage's deps, reproducing the
 * exact rules sync.ts/persistence.ts apply (last_seen_at stamp on every upsert;
 * prune rows with last_seen_at null or older than the run; skip prune on seen=0).
 */

const BASE = "https://shop.example.com/wp-json/wc/v3"

function client(): WooClient {
  return new WooClient(
    "https://shop.example.com",
    new StoreCredentials({ consumer_key: "ck_test", consumer_secret: "cs_test" }),
    "secret"
  )
}

function simpleProduct(id: number, attrs: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    name: `Product ${id}`,
    type: "simple",
    sku: `SKU-${id}`,
    price: "10.00",
    stock_quantity: 4,
    status: "publish",
    images: [{ src: "https://cdn.example.com/p.png" }],
    ...attrs,
  }
}

interface Row extends CanonicalProduct {
  last_seen_at: Date | null
}

function harness(seed: Row[] = []) {
  const catalog = new Map<string, Row>(seed.map((r) => [r.external_id, r]))
  const dispatched: Array<{ cursor: string; runStartedAt: string; seen: number }> = []
  let syncedAt: Date | null = null

  const woo = client()
  const deps: ProductSyncDeps = {
    fetchProducts: (cursor) => woo.fetchProducts(cursor),
    upsert: async (product) => {
      catalog.set(product.external_id, { ...product, last_seen_at: new Date() })
    },
    dispatchNext: async (cursor, runStartedAt, seen) => {
      dispatched.push({ cursor, runStartedAt, seen })
    },
    prune: async (runStartedAt) => {
      let removed = 0
      for (const [id, row] of catalog) {
        if (row.last_seen_at === null || row.last_seen_at < runStartedAt) {
          catalog.delete(id)
          removed++
        }
      }
      return removed
    },
    markSynced: async () => {
      syncedAt = new Date()
    },
  }

  return {
    catalog,
    dispatched,
    syncedAt: () => syncedAt,
    sync: (cursor: string | null = null, runStartedAt: string | null = null, seen = 0) =>
      runProductSyncPage("woocommerce", cursor, runStartedAt, seen, deps),
  }
}

function leftover(name: string): Row {
  return {
    external_id: "999",
    platform: "woocommerce",
    name,
    sku: null,
    price: 1,
    inventory_quantity: null,
    status: "publish",
    image_url: null,
    raw: {},
    last_seen_at: new Date(Date.now() - 86_400_000),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("woo product sync (WooProductSyncTest port)", () => {
  it("sends the publish status filter so drafts are not imported", async () => {
    const { requests } = stubFetch([[`${BASE}/products`, { body: [simpleProduct(1)] }]])

    await harness().sync()

    const listCall = requests.find((r) => r.url.pathname.endsWith("/products"))
    expect(listCall).toBeTruthy()
    expect(listCall!.url.searchParams.get("status")).toBe("publish")
    expect(listCall!.url.searchParams.get("per_page")).toBe("100")
  })

  it("pages past the first 100 when the total-pages header is stripped", async () => {
    // A security plugin / proxy removing X-WP-* used to pin totalPages to 1,
    // silently truncating the import to a single page.
    const pageOne = Array.from({ length: 100 }, (_, i) => simpleProduct(i + 1))
    stubFetch([[`${BASE}/products`, [{ body: pageOne }, { body: [simpleProduct(101)] }]]])

    const h = harness()
    const result = await h.sync()

    expect(result.completed).toBe(false)
    expect(h.dispatched).toHaveLength(1)
    expect(h.dispatched[0].cursor).toBe("2")
    expect(h.dispatched[0].seen).toBe(100)
    expect(h.syncedAt(), "a chained run must not stamp the store synced yet").toBeNull()

    // The chained page carries the run marker + count and completes the run.
    const second = await h.sync(h.dispatched[0].cursor, h.dispatched[0].runStartedAt, h.dispatched[0].seen)
    expect(second.completed).toBe(true)
    expect(second.seen).toBe(101)
    expect(h.catalog.size).toBe(101)
  })

  it("stops paging on a short page", async () => {
    stubFetch([[`${BASE}/products`, { body: [simpleProduct(1)] }]])

    const h = harness()
    await h.sync()

    expect(h.dispatched).toHaveLength(0)
    expect(h.syncedAt()).not.toBeNull()
  })

  it("honours the total-pages header when present", async () => {
    const full = Array.from({ length: 100 }, (_, i) => simpleProduct(i + 1))
    stubFetch([[`${BASE}/products`, { body: full, headers: { "X-WP-TotalPages": "1" } }]])

    const h = harness()
    await h.sync()

    // Full page, but the store says there is only one — no wasted second request.
    expect(h.dispatched).toHaveLength(0)
  })

  it("follows the total-pages header when it announces more pages", async () => {
    stubFetch([[`${BASE}/products`, { body: [simpleProduct(1)], headers: { "X-WP-TotalPages": "3" } }]])

    const h = harness()
    await h.sync()

    expect(h.dispatched.map((d) => d.cursor)).toEqual(["2"])
  })

  it("aggregates variation stock for a variable product", async () => {
    stubFetch([
      [
        `${BASE}/products/55/variations`,
        {
          body: [
            { id: 901, stock_quantity: 3 },
            { id: 902, stock_quantity: 5 },
            { id: 903, stock_quantity: null },
          ],
        },
      ],
      [
        `${BASE}/products`,
        {
          body: [
            simpleProduct(55, {
              type: "variable",
              sku: "",
              price: "10.00", // Woo reports the lowest variation price
              stock_quantity: null, // parent never carries variable stock
            }),
          ],
        },
      ],
    ])

    const h = harness()
    await h.sync()

    const product = h.catalog.get("55")!
    expect(product.inventory_quantity).toBe(8)
    expect(product.sku).toBeNull()
    expect(product.raw, "variations must not bloat the stored raw payload").not.toHaveProperty("_variations")
  })

  it("lets a parent that manages its own stock win over variations", async () => {
    stubFetch([
      [`${BASE}/products/56/variations`, { body: [{ id: 904, stock_quantity: 99 }] }],
      [`${BASE}/products`, { body: [simpleProduct(56, { type: "variable", stock_quantity: 12 })] }],
    ])

    const h = harness()
    await h.sync()

    expect(h.catalog.get("56")!.inventory_quantity).toBe(12)
  })

  it("keeps untracked stock null rather than zero", async () => {
    // Stock management off: null means "unknown", and 0 would wrongly report the
    // product as out of stock in the dashboard counters.
    stubFetch([[`${BASE}/products`, { body: [simpleProduct(57, { stock_quantity: null })] }]])

    const h = harness()
    await h.sync()

    expect(h.catalog.get("57")!.inventory_quantity).toBeNull()
  })

  it("still syncs the product when a variation lookup fails", async () => {
    stubFetch([
      [`${BASE}/products/58/variations`, { status: 500, body: [] }],
      [`${BASE}/products`, { body: [simpleProduct(58, { type: "variable", stock_quantity: null })] }],
    ])

    const h = harness()
    await h.sync()

    const product = h.catalog.get("58")!
    expect(product.inventory_quantity).toBeNull()
    expect(product.name).toBe("Product 58")
  })

  it("prunes products the store no longer returns", async () => {
    stubFetch([[`${BASE}/products`, { body: [simpleProduct(1)] }]])

    const h = harness([leftover("Unpublished leftover")])
    const result = await h.sync()

    expect(result.pruned).toBe(1)
    expect(h.catalog.has("999")).toBe(false)
    expect(h.catalog.has("1")).toBe(true)
  })

  it("does not wipe the catalog on an empty response", async () => {
    stubFetch([[`${BASE}/products`, { body: [] }]])

    const h = harness([leftover("Still real")])
    const result = await h.sync()

    expect(result.pruned).toBe(0)
    expect(h.catalog.has("999")).toBe(true)
  })

  it("throws on a failed page instead of stamping the store synced", async () => {
    stubFetch([[`${BASE}/products`, { status: 401, body: { message: "nope" } }]])

    const h = harness()
    await expect(h.sync()).rejects.toThrow(/products fetch failed \(HTTP 401\)/)
    expect(h.syncedAt()).toBeNull()
  })

  it("reports the store currency from testConnection", async () => {
    stubFetch([
      [`${BASE}/settings/general/woocommerce_currency`, { body: { value: "EUR" } }],
      [`${BASE}/products`, { body: [simpleProduct(1)] }],
    ])

    const result = await client().testConnection()

    expect(result.ok).toBe(true)
    expect(result.meta?.currency).toBe("EUR")
  })

  it("does not fail the connection when the currency lookup is rejected", async () => {
    stubFetch([
      [`${BASE}/settings/general/woocommerce_currency`, { status: 401, body: {} }],
      [`${BASE}/products`, { body: [simpleProduct(1)] }],
    ])

    const result = await client().testConnection()

    expect(result.ok).toBe(true)
    expect(result.meta ?? {}).not.toHaveProperty("currency")
  })
})

describe("woo client — paging fallback for customers and orders", () => {
  it("keeps paging customers on a full page without the header", async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({ id: i + 1 }))
    stubFetch([[`${BASE}/customers`, { body: full }]])
    expect((await client().fetchCustomers()).next).toBe("2")
  })

  it("stops paging orders on a short page without the header", async () => {
    stubFetch([[`${BASE}/orders`, { body: [{ id: 1 }] }]])
    expect((await client().fetchOrders("4")).next).toBeNull()
  })
})

describe("woo client — webhooks", () => {
  it("hydrates a single variable product for the webhook path", async () => {
    stubFetch([[`${BASE}/products/77/variations`, { body: [{ id: 1, stock_quantity: 2 }] }]])
    const hydrated = await client().hydrateProduct({ id: 77, type: "variable" })
    expect(hydrated._variations).toEqual([{ id: 1, stock_quantity: 2 }])
  })

  it("does not look up variations for a simple product", async () => {
    const { requests } = stubFetch([])
    const hydrated = await client().hydrateProduct({ id: 78, type: "simple" })
    expect(hydrated).toEqual({ id: 78, type: "simple" })
    expect(requests).toHaveLength(0)
  })

  it("names webhooks after the app, never a hardcoded brand", async () => {
    const { requests } = stubFetch([[`${BASE}/webhooks`, { status: 201, body: { id: 1 } }]])

    const result = await client().registerWebhooks("https://app.example.com/hook")

    expect(result.ok).toBe(true)
    expect(result.message).toBe("Registered 3 new webhook(s).")
    const appName = process.env.APP_NAME || "WhatsMax"
    for (const r of requests) {
      const body = r.body as { name: string; delivery_url: string; secret: string }
      expect(body.name.startsWith(`${appName} `)).toBe(true)
      expect(body.name).not.toMatch(/WhatsMine/)
      expect(body.delivery_url).toBe("https://app.example.com/hook")
      expect(body.secret).toBe("secret")
    }
  })

  it("deregisters only the hooks pointing at our callback url", async () => {
    const { requests } = stubFetch([
      [
        /\/webhooks\?/,
        {
          body: [
            { id: 10, delivery_url: "https://app.example.com/hook" },
            { id: 11, delivery_url: "https://someone-else.example.com/hook" },
            { id: 12, delivery_url: "https://app.example.com/hook" },
          ],
        },
      ],
      [/\/webhooks\/\d+/, { body: {} }],
    ])

    const result = await client().deregisterWebhooks("https://app.example.com/hook")

    expect(result).toEqual({ ok: true, message: "Removed 2 webhook(s)." })
    const deletes = requests.filter((r) => r.method === "DELETE").map((r) => r.url.pathname)
    expect(deletes).toEqual(["/wp-json/wc/v3/webhooks/10", "/wp-json/wc/v3/webhooks/12"])
  })
})
