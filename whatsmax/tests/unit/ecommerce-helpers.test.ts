import crypto from "node:crypto"
import { describe, it, expect, vi } from "vitest"
import { stripEmpty } from "@/modules/ecommerce/services/contact-fields"
import { shopifyHmacValid, shopifyStateValid } from "@/modules/ecommerce/services/oauth-signature"
import { isNewEvent, isUniqueViolation, releaseEvent } from "@/modules/ecommerce/services/webhook-dedupe"
import { buildOrderWhere } from "@/modules/ecommerce/services/order-filters"
import {
  ECOM_BACKOFF_TYPE,
  ECOM_JOBS,
  ECOM_JOB_PROFILE,
  ecommerceBackoffDelay,
  ecommerceJobOptions,
  withJobTimeout,
} from "@/modules/ecommerce/services/jobs"
import { floorToSecond, parseRunStartedAt, runProductSyncPage } from "@/modules/ecommerce/services/product-sync"

describe("contact null-stripping (ProcessEcommerceWebhookJob::resolveContact array_filter)", () => {
  it("drops null, undefined and blank strings but keeps real values", () => {
    expect(
      stripEmpty({
        phone_e164: "+15550100",
        email: null,
        first_name: "",
        last_name: "   ",
        source: "shopify",
        extra: undefined,
      })
    ).toEqual({ phone_e164: "+15550100", source: "shopify" })
  })

  it("never yields a key holding null — an explicit null would overwrite the contact", () => {
    const out = stripEmpty({ phone_e164: null, email: "a@b.co", first_name: null, last_name: null })
    expect(Object.values(out).some((v) => v === null || v === undefined)).toBe(false)
    expect(Object.keys(out)).toEqual(["email"])
  })

  it("keeps falsy-but-meaningful values", () => {
    expect(stripEmpty({ count: 0, flag: false })).toEqual({ count: 0, flag: false })
  })
})

describe("shopify OAuth HMAC", () => {
  const secret = "shpss_test_secret"
  const sign = (params: Record<string, string>) =>
    crypto
      .createHmac("sha256", secret)
      .update(
        Object.keys(params)
          .sort()
          .map((k) => `${k}=${params[k]}`)
          .join("&")
      )
      .digest("hex")

  const params = { code: "abc", shop: "demo.myshopify.com", state: "xyz", timestamp: "1700000000" }

  it("accepts a correctly signed query (hmac + signature excluded from the message)", () => {
    expect(shopifyHmacValid({ ...params, hmac: sign(params), signature: "legacy" }, secret)).toBe(true)
  })

  it("rejects a tampered param, a wrong secret, a missing hmac and a missing secret", () => {
    const hmac = sign(params)
    expect(shopifyHmacValid({ ...params, shop: "evil.myshopify.com", hmac }, secret)).toBe(false)
    expect(shopifyHmacValid({ ...params, hmac }, "other-secret")).toBe(false)
    expect(shopifyHmacValid({ ...params }, secret)).toBe(false)
    expect(shopifyHmacValid({ ...params, hmac }, null)).toBe(false)
    expect(shopifyHmacValid({ ...params, hmac: "short" }, secret), "length mismatch must not throw").toBe(false)
  })
})

describe("shopify OAuth state", () => {
  const stored = { state: "s".repeat(32), shop: "demo.myshopify.com", workspace: 7 }

  it("accepts only the exact state + shop pair the browser started with", () => {
    expect(shopifyStateValid(stored, stored.state, stored.shop)).toBe(true)
    expect(shopifyStateValid(stored, "t".repeat(32), stored.shop)).toBe(false)
    expect(shopifyStateValid(stored, stored.state, "other.myshopify.com")).toBe(false)
    expect(shopifyStateValid(stored, "", stored.shop)).toBe(false)
  })

  it("rejects a missing / partial cookie", () => {
    expect(shopifyStateValid(null, "x", "demo.myshopify.com")).toBe(false)
    expect(shopifyStateValid({ state: "x", shop: "demo.myshopify.com" }, "x", "demo.myshopify.com")).toBe(false)
  })
})

describe("webhook idempotency (WebhookIdempotencyService)", () => {
  it("is new on a successful insert", async () => {
    expect(await isNewEvent("ecom_shopify_1", "orders/create_1", async () => ({}))).toBe(true)
  })

  it("is a duplicate only on a unique-constraint violation", async () => {
    const dup = Object.assign(new Error("Unique constraint failed"), { code: "P2002" })
    expect(isUniqueViolation(dup)).toBe(true)
    expect(
      await isNewEvent("ecom_shopify_1", "orders/create_1", async () => {
        throw dup
      })
    ).toBe(false)
  })

  it("fails OPEN on any other DB error — the event is processed, not dropped", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const down = Object.assign(new Error("Can't reach database server"), { code: "P1001" })
    expect(
      await isNewEvent("ecom_shopify_1", "orders/create_2", async () => {
        throw down
      })
    ).toBe(true)
    expect(
      await isNewEvent("ecom_shopify_1", "orders/create_3", async () => {
        throw new Error("boom")
      })
    ).toBe(true)
    expect(spy).toHaveBeenCalledTimes(2)
    spy.mockRestore()
  })

  it("release never throws", async () => {
    const calls: string[] = []
    await releaseEvent("p", "e", async (p, e) => void calls.push(`${p}/${e}`))
    await expect(
      releaseEvent("p", "e", async () => {
        throw new Error("db down")
      })
    ).resolves.toBeUndefined()
    expect(calls).toEqual(["p/e"])
  })
})

describe("order list filters (OrderController@index)", () => {
  const noContacts = async () => []

  it("always scopes to the workspace", async () => {
    expect(await buildOrderWhere(42, {}, noContacts)).toEqual({ workspace_id: 42 })
  })

  it("applies store, fulfillment and financial filters", async () => {
    expect(
      await buildOrderWhere(42, { store_id: "3", fulfillment: "fulfilled", financial: "paid" }, noContacts)
    ).toEqual({ workspace_id: 42, store_id: 3, fulfillment_status: "fulfilled", financial_status: "paid" })
  })

  it("ignores a non-numeric store id instead of querying NaN", async () => {
    expect(await buildOrderWhere(42, { store_id: "abc" }, noContacts)).toEqual({ workspace_id: 42 })
  })

  it("searches the order number OR the matching contacts, looked up inside the workspace", async () => {
    const lookup = vi.fn(async () => [5, 9])
    const where = await buildOrderWhere(42, { search: "  amy@example.com " }, lookup)
    expect(lookup).toHaveBeenCalledWith(42, "amy@example.com")
    expect(where).toEqual({
      workspace_id: 42,
      OR: [{ number: { contains: "amy@example.com" } }, { contact_id: { in: [5, 9] } }],
    })
  })

  it("falls back to number-only when no contact matches, and skips blank searches", async () => {
    expect(await buildOrderWhere(42, { search: "1001" }, noContacts)).toEqual({
      workspace_id: 42,
      OR: [{ number: { contains: "1001" } }],
    })
    const lookup = vi.fn(noContacts)
    expect(await buildOrderWhere(42, { search: "   " }, lookup)).toEqual({ workspace_id: 42 })
    expect(lookup).not.toHaveBeenCalled()
  })
})

describe("job retry profile ($tries / $backoff / $timeout)", () => {
  it("walks the [30,120,300] s ladder and clamps beyond it", () => {
    expect(ecommerceBackoffDelay(1)).toBe(30_000)
    expect(ecommerceBackoffDelay(2)).toBe(120_000)
    expect(ecommerceBackoffDelay(3)).toBe(300_000)
    expect(ecommerceBackoffDelay(9)).toBe(300_000)
    expect(ecommerceBackoffDelay(0)).toBe(30_000)
  })

  it("gives every ecommerce job a profile and the custom backoff type", () => {
    for (const name of Object.values(ECOM_JOBS)) {
      expect(ECOM_JOB_PROFILE[name], name).toBeTruthy()
      expect(ecommerceJobOptions(name).backoff).toEqual({ type: ECOM_BACKOFF_TYPE })
    }
    expect(ecommerceJobOptions(ECOM_JOBS.syncProducts)).toMatchObject({ attempts: 3 })
    expect(ecommerceJobOptions(ECOM_JOBS.registerWebhooks)).toMatchObject({ attempts: 2 })
    expect(ECOM_JOB_PROFILE[ECOM_JOBS.syncProducts].timeoutMs).toBe(300_000)
    expect(ECOM_JOB_PROFILE[ECOM_JOBS.processWebhook].timeoutMs).toBe(60_000)
    expect(ecommerceJobOptions(ECOM_JOBS.checkAbandonedCart, { delay: 60_000 })).toMatchObject({ attempts: 2, delay: 60_000 })
  })

  it("BullMQ job names contain no colon", () => {
    for (const name of Object.values(ECOM_JOBS)) expect(name).not.toContain(":")
    expect(ECOM_BACKOFF_TYPE).not.toContain(":")
  })

  it("times a hung job out, and passes results / errors through otherwise", async () => {
    vi.useFakeTimers()
    try {
      const hung = withJobTimeout(ECOM_JOBS.processWebhook, new Promise(() => {}))
      const assertion = expect(hung).rejects.toThrow(/timed out after 60s/)
      await vi.advanceTimersByTimeAsync(60_000)
      await assertion
    } finally {
      vi.useRealTimers()
    }
    await expect(withJobTimeout(ECOM_JOBS.processWebhook, Promise.resolve("ok"))).resolves.toBe("ok")
    await expect(withJobTimeout(ECOM_JOBS.processWebhook, Promise.reject(new Error("bad")))).rejects.toThrow("bad")
    await expect(withJobTimeout("unknown-job", Promise.resolve(1))).resolves.toBe(1)
  })
})

describe("product sync page core — pruning rules (SyncStoreProductsJob::prune)", () => {
  function deps(pages: Record<string, { products: Record<string, unknown>[]; next: string | null }>) {
    const calls = { upserts: [] as string[], prune: [] as Array<[Date, number]>, next: [] as unknown[], synced: 0 }
    return {
      calls,
      deps: {
        fetchProducts: async (cursor: string | null) => pages[cursor ?? "first"],
        upsert: async (p: { external_id: string }) => void calls.upserts.push(p.external_id),
        dispatchNext: async (c: string, startedAt: string, seen: number) => void calls.next.push([c, startedAt, seen]),
        prune: async (startedAt: Date, seen: number) => {
          calls.prune.push([startedAt, seen])
          return 2
        },
        markSynced: async () => void calls.synced++,
        now: () => new Date("2026-03-01T10:00:00.789Z"),
      },
    }
  }

  it("prunes only after the LAST page, with the run marker from the first page", async () => {
    const d = deps({
      first: { products: [{ id: 1 }, { id: 2 }], next: "2" },
      "2": { products: [{ id: 3 }], next: null },
    })

    const first = await runProductSyncPage("woocommerce", null, null, 0, d.deps)
    expect(first).toEqual({ seen: 2, next: "2", completed: false, pruned: 0 })
    expect(d.calls.prune).toHaveLength(0)
    expect(d.calls.synced).toBe(0)
    expect(d.calls.next).toEqual([["2", "2026-03-01T10:00:00.000Z", 2]])

    const last = await runProductSyncPage("woocommerce", "2", "2026-03-01T10:00:00.000Z", 2, d.deps)
    expect(last).toEqual({ seen: 3, next: null, completed: true, pruned: 2 })
    expect(d.calls.prune).toHaveLength(1)
    expect(d.calls.prune[0][0].toISOString()).toBe("2026-03-01T10:00:00.000Z")
    expect(d.calls.prune[0][1]).toBe(3)
    expect(d.calls.synced).toBe(1)
  })

  it("skips products without an external id and never prunes when nothing was seen", async () => {
    const d = deps({ first: { products: [{ name: "no id" }], next: null } })
    const result = await runProductSyncPage("woocommerce", null, null, 0, d.deps)
    expect(result).toMatchObject({ seen: 0, completed: true, pruned: 0 })
    expect(d.calls.upserts).toEqual([])
    expect(d.calls.prune).toHaveLength(0)
    expect(d.calls.synced, "the run still completes").toBe(1)
  })

  it("does not loop when the platform returns the same cursor again", async () => {
    const d = deps({ "2": { products: [{ id: 1 }], next: "2" } })
    const result = await runProductSyncPage("woocommerce", "2", null, 0, d.deps)
    expect(result.completed).toBe(true)
    expect(d.calls.next).toHaveLength(0)
  })

  it("floors the run marker to the second and tolerates a bad marker", () => {
    expect(floorToSecond(new Date("2026-03-01T10:00:00.999Z")).toISOString()).toBe("2026-03-01T10:00:00.000Z")
    expect(parseRunStartedAt("not-a-date")).toBeNull()
    expect(parseRunStartedAt(null)).toBeNull()
    expect(parseRunStartedAt("2026-03-01T10:00:00.000Z")?.getTime()).toBe(Date.parse("2026-03-01T10:00:00.000Z"))
  })
})
