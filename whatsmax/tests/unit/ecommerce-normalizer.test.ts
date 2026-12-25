import { describe, it, expect } from "vitest"
import { normalize, mapProduct, cleanPhone } from "@/modules/ecommerce/services/normalizer"

/**
 * PayloadNormalizer port: three platforms × their webhook topics collapse into
 * one canonical event shape. Ignored topics MUST return null — firing an
 * automation on every Woo "order.updated" would message customers repeatedly.
 */

describe("normalizer — shopify", () => {
  const order = {
    id: 820982911946154500,
    name: "#1001",
    email: "jon@example.com",
    phone: "+1 (555) 010-2030",
    currency: "USD",
    total_price: "199.50",
    financial_status: "paid",
    fulfillment_status: null,
    created_at: "2026-01-05T10:00:00Z",
    customer: { first_name: "Jon", last_name: "Snow", phone: null },
    line_items: [{ title: "Sword", quantity: 2, price: "99.75" }],
    fulfillments: [{ tracking_number: "TRK1", tracking_urls: ["https://track/1"] }],
  }

  it("maps orders/create to order.placed with contact + context tokens", () => {
    const e = normalize("shopify", "orders/create", order, "Demo Shop")!
    expect(e.event_type).toBe("order.placed")
    expect(e.order).toMatchObject({
      platform: "shopify",
      number: "#1001",
      status: "open",
      financial_status: "paid",
      currency: "USD",
      total: 199.5,
      tracking_number: "TRK1",
      tracking_url: "https://track/1",
    })
    expect(e.order!.external_order_id).toBe(String(order.id))
    expect(e.order!.placed_at?.toISOString()).toBe("2026-01-05T10:00:00.000Z")
    expect(e.order!.line_items).toEqual([{ title: "Sword", quantity: 2, price: "99.75" }])
    expect(e.contact).toEqual({
      phone_e164: "+15550102030",
      email: "jon@example.com",
      first_name: "Jon",
      last_name: "Snow",
    })
    expect(e.context).toMatchObject({ order_number: "#1001", order_total: "199.5", store_name: "Demo Shop" })
  })

  it("maps fulfilled / cancelled topics and flags cancelled orders", () => {
    expect(normalize("shopify", "orders/fulfilled", order)!.event_type).toBe("order.fulfilled")
    const cancelled = normalize("shopify", "orders/cancelled", { ...order, cancelled_at: "2026-01-06T00:00:00Z" })!
    expect(cancelled.event_type).toBe("order.cancelled")
    expect(cancelled.order!.status).toBe("cancelled")
  })

  it("maps checkouts/create to a deferred cart with the recovery url", () => {
    const e = normalize("shopify", "checkouts/create", {
      token: "chk_1",
      total_price: "40.00",
      currency: "EUR",
      email: "a@b.co",
      abandoned_checkout_url: "https://shop/recover/1",
      line_items: [],
    })!
    expect(e.event_type).toBe("cart.abandoned")
    expect(e.order).toBeNull()
    expect(e.cart).toMatchObject({ external_id: "chk_1", total: 40, currency: "EUR", recovery_url: "https://shop/recover/1" })
    expect(e.cart!.recovery_delay_minutes).toBeUndefined()
    expect(e.cart!.abandoned_at, "a missing date must be null, never 'now'").toBeNull()
    expect(e.contact.phone_e164).toBeNull()
  })

  it("sums variant inventory on products/update and ignores unknown topics", () => {
    const e = normalize("shopify", "products/update", {
      id: 7,
      title: "Tee",
      status: "active",
      variants: [
        { sku: "T-S", price: "12.00", inventory_quantity: 3 },
        { sku: "T-M", price: "12.00", inventory_quantity: 0 },
        { sku: "T-L", price: "12.00" },
      ],
      images: [{ src: "https://cdn/tee.png" }],
    })!
    expect(e.event_type).toBe("product.updated")
    expect(e.product).toMatchObject({ external_id: "7", sku: "T-S", price: 12, inventory_quantity: 3, image_url: "https://cdn/tee.png" })
    expect(normalize("shopify", "app/uninstalled", {})).toBeNull()
  })
})

describe("normalizer — woocommerce", () => {
  const order = {
    id: 55,
    number: "55",
    status: "processing",
    currency: "GBP",
    total: "30.00",
    date_created: "2026-02-01T08:30:00",
    billing: { email: "amy@example.com", phone: "07700 900123", first_name: "Amy", last_name: "Pond" },
    line_items: [{ name: "Fez", quantity: 1, price: 30 }],
  }

  it("maps order.created to order.placed", () => {
    const e = normalize("woocommerce", "order.created", order, "Woo")!
    expect(e.event_type).toBe("order.placed")
    expect(e.order).toMatchObject({ external_order_id: "55", number: "55", total: 30, fulfillment_status: null })
    expect(e.contact).toMatchObject({ email: "amy@example.com", phone_e164: "07700900123", first_name: "Amy" })
  })

  it("only reacts to order.updated for completed / cancelled / refunded", () => {
    expect(normalize("woocommerce", "order.updated", order), "a plain status edit must be ignored").toBeNull()
    const done = normalize("woocommerce", "order.updated", { ...order, status: "completed" })!
    expect(done.event_type).toBe("order.fulfilled")
    expect(done.order!.fulfillment_status).toBe("fulfilled")
    expect(normalize("woocommerce", "order.updated", { ...order, status: "refunded" })!.event_type).toBe("order.cancelled")
    expect(normalize("woocommerce", "order.updated", { ...order, status: "cancelled" })!.event_type).toBe("order.cancelled")
  })

  it("aggregates variation stock, keeps the parent's own stock, and strips _variations from raw", () => {
    const variable = {
      id: 9,
      name: "Hoodie",
      type: "variable",
      sku: "",
      price: "25.00",
      stock_quantity: null,
      _variations: [{ stock_quantity: 3 }, { stock_quantity: "5" }, { stock_quantity: null }],
    }
    const mapped = mapProduct("woocommerce", variable)!
    expect(mapped.inventory_quantity).toBe(8)
    expect(mapped.sku).toBeNull()
    expect(mapped.raw).not.toHaveProperty("_variations")
    expect(mapped.raw.id).toBe(9)
    expect(variable._variations, "the input payload must not be mutated").toHaveLength(3)

    expect(mapProduct("woocommerce", { ...variable, stock_quantity: 12 })!.inventory_quantity).toBe(12)
    expect(mapProduct("woocommerce", { ...variable, stock_quantity: 0 })!.inventory_quantity, "a managed 0 is a real 0").toBe(0)
    expect(
      mapProduct("woocommerce", { ...variable, _variations: [{ stock_quantity: null }] })!.inventory_quantity,
      "untracked everywhere stays null, not 0"
    ).toBeNull()
    expect(mapProduct("woocommerce", { id: 1, name: "Simple" })!.inventory_quantity).toBeNull()
  })

  it("routes product.updated to a product event", () => {
    const e = normalize("woocommerce", "product.updated", { id: 3, name: "Mug", price: "4", stock_quantity: 2 })!
    expect(e.event_type).toBe("product.updated")
    expect(e.product).toMatchObject({ external_id: "3", name: "Mug", price: 4, inventory_quantity: 2 })
    expect(e.order).toBeNull()
    expect(e.cart).toBeNull()
  })
})

describe("normalizer — bigcommerce (hydrated payloads, canonical topics)", () => {
  it("maps an order with its hydrated products", () => {
    const e = normalize("bigcommerce", "order.fulfilled", {
      id: 101,
      status: "Shipped",
      payment_status: "captured",
      currency_code: "USD",
      total_inc_tax: "75.00",
      date_created: "Tue, 03 Mar 2026 12:00:00 +0000",
      billing_address: { email: "bc@example.com", phone: "+44 20 7946 0000", first_name: "B", last_name: "C" },
      _products: [{ name: "Lamp", quantity: 3, price_inc_tax: "25.00" }],
    })!
    expect(e.event_type).toBe("order.fulfilled")
    expect(e.order).toMatchObject({ external_order_id: "101", number: "#101", fulfillment_status: "fulfilled", total: 75 })
    expect(e.order!.line_items).toEqual([{ title: "Lamp", quantity: 3, price: "25.00" }])
    expect(e.contact.phone_e164).toBe("+442079460000")
  })

  it("maps an abandoned cart with an email-only contact and a 1-minute delay", () => {
    const e = normalize("bigcommerce", "cart.abandoned", {
      id: "cart-1",
      email: "only@example.com",
      cart_amount: 12.5,
      currency: { code: "USD" },
      line_items: { physical_items: [{ name: "Pen", quantity: 1, list_price: 12.5 }] },
      _recovery_url: "https://bc/recover",
    })!
    expect(e.cart).toMatchObject({ external_id: "cart-1", total: 12.5, recovery_url: "https://bc/recover", recovery_delay_minutes: 1 })
    expect(e.contact).toEqual({ phone_e164: null, email: "only@example.com", first_name: null, last_name: null })
  })

  it("maps customer.created and hidden products; ignores unknown events/platforms", () => {
    const c = normalize("bigcommerce", "customer.created", { id: 5, email: "n@e.co", first_name: "N" }, "BC")!
    expect(c.event_type).toBe("customer.created")
    expect(c.contact.external_id).toBe("5")
    expect(c.context).toEqual({ store_name: "BC" })

    const p = mapProduct("bigcommerce", { id: 8, name: "Desk", sku: "", price: 120, inventory_level: 0, is_visible: false })!
    expect(p).toMatchObject({ external_id: "8", sku: null, inventory_quantity: 0, status: "hidden" })

    expect(normalize("bigcommerce", "store/sku/updated", {})).toBeNull()
    expect(normalize("magento", "order.created", {})).toBeNull()
    expect(mapProduct("magento", {})).toBeNull()
  })
})

describe("normalizer — cleanPhone", () => {
  it("keeps a leading + and digits only; empty becomes null", () => {
    expect(cleanPhone("+1 (415) 555-0100")).toBe("+14155550100")
    expect(cleanPhone("0044 20 7946")).toBe("0044207946")
    expect(cleanPhone("n/a")).toBeNull()
    expect(cleanPhone("")).toBeNull()
    expect(cleanPhone(null)).toBeNull()
  })
})
