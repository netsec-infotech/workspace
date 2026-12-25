import { describe, it, expect } from "vitest"
import {
  buildWebhookContext,
  extractIdentity,
  firstValue,
  flatten,
  getPath,
  getStringPath,
  payloadTokenPaths,
  storablePayload,
  MAX_STORED_PAYLOAD_BYTES,
} from "@/modules/automation/webhook-payload"
import { resolvePlatform } from "@/modules/automation/webhook-platforms"

/**
 * Reading real platform bodies. The Shopify and WooCommerce fixtures below are
 * trimmed copies of what those platforms actually post — the field positions
 * are the whole point, so they are not simplified.
 */

const shopifyOrder = {
  id: 820982911946154508,
  order_number: 1234,
  email: "Jane.Doe@example.com",
  phone: null,
  total_price: "124.50",
  currency: "USD",
  customer: {
    id: 115310627314723954,
    email: "customer.record@example.com",
    first_name: "Jane",
    last_name: "Doe",
    phone: "+1 (415) 555-0132",
  },
  line_items: [
    { id: 1, title: "Blue mug", quantity: 2 },
    { id: 2, title: "Red mug", quantity: 1 },
  ],
}

const wooOrder = {
  id: 727,
  status: "processing",
  currency: "EUR",
  billing: {
    first_name: "Karl",
    last_name: "Schmidt",
    email: "karl@example.de",
    phone: "+49 30 123456",
  },
  line_items: [{ name: "Widget", quantity: 1 }],
}

describe("getPath", () => {
  it("walks dotted paths and array indexes", () => {
    expect(getPath(shopifyOrder, "customer.first_name")).toBe("Jane")
    expect(getPath(shopifyOrder, "line_items.1.title")).toBe("Red mug")
    expect(getPath(shopifyOrder, "line_items[0].title")).toBe("Blue mug")
  })

  it("returns undefined instead of throwing on anything unexpected", () => {
    expect(getPath(shopifyOrder, "customer.address.city")).toBeUndefined()
    expect(getPath(shopifyOrder, "line_items.9.title")).toBeUndefined()
    expect(getPath(null, "a.b")).toBeUndefined()
    expect(getPath(shopifyOrder, "")).toBeUndefined()
  })

  it("refuses prototype-poisoning paths", () => {
    expect(getPath({ a: 1 }, "__proto__.polluted")).toBeUndefined()
    expect(getPath({ a: 1 }, "constructor.prototype")).toBeUndefined()
  })

  it("treats objects and arrays as no value when a scalar is wanted", () => {
    expect(getStringPath(shopifyOrder, "customer")).toBe("")
    expect(getStringPath(shopifyOrder, "line_items")).toBe("")
    expect(getStringPath(shopifyOrder, "order_number")).toBe("1234")
  })

  it("picks the first path that has a value", () => {
    expect(firstValue(wooOrder, ["email", "billing.email"])).toBe("karl@example.de")
    expect(firstValue(wooOrder, ["nope", "still.nope"])).toBe("")
  })
})

describe("flatten", () => {
  it("produces dotted keys plus array counts", () => {
    const flat = flatten(shopifyOrder, "payload")
    expect(flat["payload.customer.first_name"]).toBe("Jane")
    expect(flat["payload.line_items.0.title"]).toBe("Blue mug")
    expect(flat["payload.line_items.count"]).toBe("2")
  })

  it("renders null as an empty string rather than the word null", () => {
    expect(flatten({ phone: null }, "payload")["payload.phone"]).toBe("")
  })

  it("stops at the depth and key caps", () => {
    // A 12-deep chain: only the levels within MAX_FLATTEN_DEPTH are emitted.
    let deep: Record<string, unknown> = { value: "bottom" }
    for (let i = 0; i < 12; i++) deep = { [`l${i}`]: deep }
    const flat = flatten(deep, "payload")
    expect(Object.keys(flat).length).toBeLessThan(12)

    const wide: Record<string, unknown> = {}
    for (let i = 0; i < 500; i++) wide[`k${i}`] = i
    expect(Object.keys(flatten(wide, "payload")).length).toBeLessThanOrEqual(250)
  })

  it("lists token paths without the synthetic counts", () => {
    const tokens = payloadTokenPaths(shopifyOrder)
    expect(tokens).toContain("payload.customer.email")
    expect(tokens.every((t) => !t.endsWith(".count"))).toBe(true)
  })
})

describe("extractIdentity", () => {
  it("reads a Shopify order the way Shopify writes it", () => {
    const identity = extractIdentity(shopifyOrder, resolvePlatform("shopify"))
    expect(identity.email).toBe("jane.doe@example.com") // lower-cased for matching
    expect(identity.phone).toBe("+14155550132") // punctuation stripped, + kept
    expect(identity.first_name).toBe("Jane")
    expect(identity.last_name).toBe("Doe")
  })

  it("reads a WooCommerce order out of its billing block", () => {
    const identity = extractIdentity(wooOrder, resolvePlatform("woocommerce"))
    expect(identity.email).toBe("karl@example.de")
    expect(identity.phone).toBe("+4930123456")
    expect(identity.first_name).toBe("Karl")
  })

  it("lets a user mapping override the preset entirely", () => {
    const payload = { email: "root@example.com", data: { buyer: { mail: "mapped@example.com" } } }
    const identity = extractIdentity(payload, resolvePlatform("custom"), {
      email: "data.buyer.mail",
    })
    // The mapped path wins: a stray root-level `email` must not shadow it.
    expect(identity.email).toBe("mapped@example.com")
  })

  it("rejects values that are not usable identifiers", () => {
    const identity = extractIdentity({ email: "N/A", phone: "n/a" }, resolvePlatform("custom"))
    expect(identity.email).toBeNull()
    expect(identity.phone).toBeNull()
  })

  it("returns nulls for a payload with no identity at all", () => {
    const identity = extractIdentity({ ping: true }, resolvePlatform("custom"))
    expect(identity).toEqual({ email: null, phone: null, first_name: null, last_name: null })
  })
})

describe("buildWebhookContext", () => {
  it("exposes the raw payload and flattened tokens side by side", () => {
    const ctx = buildWebhookContext(shopifyOrder, { event: "orders/create", platform: "shopify" })
    expect(ctx.payload).toBe(shopifyOrder)
    expect(ctx["payload.customer.email"]).toBe("customer.record@example.com")
    expect(ctx.webhook_event).toBe("orders/create")
    expect(ctx.webhook_platform).toBe("shopify")
  })
})

describe("storablePayload", () => {
  it("passes normal payloads through untouched", () => {
    expect(storablePayload(wooOrder)).toBe(wooOrder)
  })

  it("truncates a body too large to keep in the log", () => {
    const huge = { blob: "x".repeat(MAX_STORED_PAYLOAD_BYTES + 100) }
    const stored = storablePayload(huge) as Record<string, unknown>
    expect(stored._truncated).toBe(true)
    expect(String(stored._preview).length).toBeLessThanOrEqual(MAX_STORED_PAYLOAD_BYTES)
  })

  it("survives a payload with a cycle in it", () => {
    const cyclic: Record<string, unknown> = { name: "loop" }
    cyclic.self = cyclic
    expect(storablePayload(cyclic)).toHaveProperty("_error")
  })
})
