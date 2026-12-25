/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Normalizes raw Shopify / WooCommerce / BigCommerce payloads into one canonical
 * commerce-event shape consumed by the webhook processor + sync jobs. TS port of
 * Services/PayloadNormalizer.php.
 */

export interface CanonicalContact {
  external_id?: string
  phone_e164: string | null
  email: string | null
  first_name: string | null
  last_name: string | null
}

export interface LineItem {
  title: string
  quantity: number
  price: string
}

export interface CanonicalOrder {
  external_order_id: string
  platform: string
  number: string
  status: string | null
  financial_status: string | null
  fulfillment_status: string | null
  currency: string | null
  total: number
  line_items: LineItem[]
  tracking_url: string | null
  tracking_number: string | null
  placed_at: Date | null
  raw: any
}

export interface CanonicalCart {
  external_id: string
  total: number
  currency: string | null
  line_items: LineItem[]
  recovery_url: string | null
  abandoned_at: Date | null
  /** Minutes to wait before treating the cart as abandoned (webhook processor). */
  recovery_delay_minutes?: number
}

export interface CanonicalProduct {
  external_id: string
  platform: string
  name: string
  sku: string | null
  price: number
  inventory_quantity: number | null
  status: string | null
  image_url: string | null
  raw: any
}

export interface NormalizedEvent {
  event_type: string | null
  contact: CanonicalContact
  order: CanonicalOrder | null
  cart: CanonicalCart | null
  product?: CanonicalProduct
  context: Record<string, string>
}

const EMPTY_CONTACT: CanonicalContact = {
  phone_e164: null,
  email: null,
  first_name: null,
  last_name: null,
}

/** Null when the topic should be ignored. */
export function normalize(
  platform: string,
  topic: string,
  payload: any,
  storeName = ""
): NormalizedEvent | null {
  switch (platform) {
    case "shopify":
      return shopify(topic, payload, storeName)
    case "woocommerce":
      return woocommerce(topic, payload, storeName)
    case "bigcommerce":
      return bigcommerce(topic, payload, storeName)
    default:
      return null
  }
}

/** Map a raw platform product into the canonical product shape. */
export function mapProduct(platform: string, p: any): CanonicalProduct | null {
  switch (platform) {
    case "shopify":
      return shopifyProduct(p)
    case "woocommerce":
      return wooProduct(p)
    case "bigcommerce":
      return bigcommerceProduct(p)
    default:
      return null
  }
}

// ── BigCommerce (payloads already hydrated; topic is the canonical event) ──────

function bigcommerce(event: string, p: any, storeName: string): NormalizedEvent | null {
  switch (event) {
    case "order.placed":
    case "order.fulfilled":
    case "order.cancelled":
    case "order.updated":
      return bigcommerceOrder(event, p, storeName)
    case "cart.abandoned":
      return bigcommerceCart(p, storeName)
    case "customer.created":
      return bigcommerceCustomer(p, storeName)
    case "product.updated":
      return productEvent("bigcommerce", p)
    default:
      return null
  }
}

function bigcommerceOrder(event: string, p: any, storeName: string): NormalizedEvent {
  const bill = p.billing_address ?? {}
  const status = String(p.status ?? "")

  const order: CanonicalOrder = {
    external_order_id: String(p.id ?? ""),
    platform: "bigcommerce",
    number: `#${p.id ?? ""}`,
    status,
    financial_status: p.payment_status ?? null,
    fulfillment_status: ["Shipped", "Completed", "Partially Shipped"].includes(status) ? "fulfilled" : null,
    currency: p.currency_code ?? null,
    total: Number(p.total_inc_tax ?? 0),
    line_items: (p._products ?? []).map((i: any) => ({
      title: i.name ?? "",
      quantity: Number(i.quantity ?? 1),
      price: String(i.price_inc_tax ?? i.base_price ?? "0"),
    })),
    tracking_url: null,
    tracking_number: null,
    placed_at: parseDate(p.date_created),
    raw: p,
  }

  const contact: CanonicalContact = {
    phone_e164: cleanPhone(bill.phone),
    email: bill.email ?? null,
    first_name: bill.first_name ?? null,
    last_name: bill.last_name ?? null,
  }

  return { event_type: event, contact, order, cart: null, context: orderContext(order, storeName) }
}

function bigcommerceCart(p: any, storeName: string): NormalizedEvent {
  const items = p.line_items?.physical_items ?? []
  const cart: CanonicalCart = {
    external_id: String(p.id ?? ""),
    total: Number(p.cart_amount ?? p.base_amount ?? 0),
    currency: p.currency?.code ?? null,
    line_items: items.map((i: any) => ({
      title: i.name ?? "",
      quantity: Number(i.quantity ?? 1),
      price: String(i.list_price ?? i.sale_price ?? "0"),
    })),
    recovery_url: p._recovery_url ?? null,
    abandoned_at: parseDate(p.updated_time),
    // BigCommerce fires this only once the cart is already abandoned.
    recovery_delay_minutes: 1,
  }

  return {
    event_type: "cart.abandoned",
    contact: { ...EMPTY_CONTACT, email: p.email ?? null },
    order: null,
    cart,
    context: {
      cart_total: String(cart.total),
      order_currency: String(cart.currency ?? ""),
      recovery_url: String(cart.recovery_url ?? ""),
      store_name: storeName,
    },
  }
}

function bigcommerceCustomer(p: any, storeName: string): NormalizedEvent {
  return {
    event_type: "customer.created",
    contact: {
      external_id: String(p.id ?? ""),
      phone_e164: cleanPhone(p.phone),
      email: p.email ?? null,
      first_name: p.first_name ?? null,
      last_name: p.last_name ?? null,
    },
    order: null,
    cart: null,
    context: { store_name: storeName },
  }
}

// ── Shopify ────────────────────────────────────────────────────────────────

function shopify(topic: string, p: any, storeName: string): NormalizedEvent | null {
  switch (topic) {
    case "orders/create":
      return shopifyOrder("order.placed", p, storeName)
    case "orders/fulfilled":
      return shopifyOrder("order.fulfilled", p, storeName)
    case "orders/cancelled":
      return shopifyOrder("order.cancelled", p, storeName)
    case "checkouts/create":
      return shopifyCheckout(p, storeName)
    case "products/update":
      return productEvent("shopify", p)
    default:
      return null
  }
}

function shopifyOrder(event: string, p: any, storeName: string): NormalizedEvent {
  const customer = p.customer ?? {}
  const ship = p.shipping_address ?? {}
  const bill = p.billing_address ?? {}
  const fulfillment = p.fulfillments?.[0] ?? {}

  const order: CanonicalOrder = {
    external_order_id: String(p.id ?? ""),
    platform: "shopify",
    number: p.name ?? `#${p.order_number ?? ""}`,
    status: p.cancelled_at ? "cancelled" : "open",
    financial_status: p.financial_status ?? null,
    fulfillment_status: p.fulfillment_status ?? null,
    currency: p.currency ?? null,
    total: Number(p.total_price ?? 0),
    line_items: shopifyLineItems(p.line_items ?? []),
    tracking_url: fulfillment.tracking_url ?? fulfillment.tracking_urls?.[0] ?? null,
    tracking_number: fulfillment.tracking_number ?? null,
    placed_at: parseDate(p.created_at),
    raw: p,
  }

  const contact: CanonicalContact = {
    phone_e164: cleanPhone(p.phone ?? customer.phone ?? ship.phone ?? bill.phone ?? null),
    email: p.email ?? customer.email ?? null,
    first_name: customer.first_name ?? ship.first_name ?? null,
    last_name: customer.last_name ?? ship.last_name ?? null,
  }

  return { event_type: event, contact, order, cart: null, context: orderContext(order, storeName) }
}

function shopifyCheckout(p: any, storeName: string): NormalizedEvent {
  const customer = p.customer ?? {}
  const cart: CanonicalCart = {
    external_id: String(p.id ?? p.token ?? ""),
    total: Number(p.total_price ?? 0),
    currency: p.currency ?? null,
    line_items: shopifyLineItems(p.line_items ?? []),
    recovery_url: p.abandoned_checkout_url ?? null,
    abandoned_at: parseDate(p.created_at),
  }

  const contact: CanonicalContact = {
    phone_e164: cleanPhone(p.phone ?? customer.phone ?? null),
    email: p.email ?? customer.email ?? null,
    first_name: customer.first_name ?? null,
    last_name: customer.last_name ?? null,
  }

  return {
    event_type: "cart.abandoned", // deferred — scheduled by the processor, not fired immediately
    contact,
    order: null,
    cart,
    context: {
      cart_total: String(cart.total),
      order_currency: String(cart.currency ?? ""),
      recovery_url: String(cart.recovery_url ?? ""),
      store_name: storeName,
    },
  }
}

// ── WooCommerce ──────────────────────────────────────────────────────────────

function woocommerce(topic: string, p: any, storeName: string): NormalizedEvent | null {
  if (topic === "product.updated") {
    return productEvent("woocommerce", p)
  }

  const status = p.status ?? ""
  let event: string | null = null
  if (topic === "order.created") event = "order.placed"
  else if (topic === "order.updated" && status === "completed") event = "order.fulfilled"
  else if (topic === "order.updated" && ["cancelled", "refunded"].includes(status)) event = "order.cancelled"

  if (event === null) return null // ignore other updates to avoid duplicate triggers

  const billing = p.billing ?? {}

  const order: CanonicalOrder = {
    external_order_id: String(p.id ?? ""),
    platform: "woocommerce",
    number: p.number ?? String(p.id ?? ""),
    status,
    financial_status: p.status ?? null,
    fulfillment_status: status === "completed" ? "fulfilled" : null,
    currency: p.currency ?? null,
    total: Number(p.total ?? 0),
    line_items: wooLineItems(p.line_items ?? []),
    tracking_url: null,
    tracking_number: null,
    placed_at: parseDate(p.date_created ?? p.date_created_gmt),
    raw: p,
  }

  const contact: CanonicalContact = {
    phone_e164: cleanPhone(billing.phone),
    email: billing.email ?? null,
    first_name: billing.first_name ?? null,
    last_name: billing.last_name ?? null,
  }

  return { event_type: event, contact, order, cart: null, context: orderContext(order, storeName) }
}

// ── Products ─────────────────────────────────────────────────────────────────

function productEvent(platform: string, p: any): NormalizedEvent {
  return {
    event_type: "product.updated",
    contact: { ...EMPTY_CONTACT },
    order: null,
    cart: null,
    product: mapProduct(platform, p) ?? undefined,
    context: {},
  }
}

function shopifyProduct(p: any): CanonicalProduct {
  const variants = p.variants ?? []
  const first = variants[0] ?? {}
  let inventory: number | null = null
  for (const v of variants) {
    if (v.inventory_quantity !== undefined && v.inventory_quantity !== null) {
      inventory = (inventory ?? 0) + Number(v.inventory_quantity)
    }
  }

  return {
    external_id: String(p.id ?? ""),
    platform: "shopify",
    name: p.title ?? "",
    sku: first.sku ?? null,
    price: Number(first.price ?? 0),
    inventory_quantity: inventory,
    status: p.status ?? null,
    image_url: p.image?.src ?? p.images?.[0]?.src ?? null,
    raw: p,
  }
}

function wooProduct(p: any): CanonicalProduct {
  // WooClient hydrates variable products with their variations; keep them out
  // of `raw` so a 100-variation product doesn't bloat the stored payload.
  const variations: any[] = Array.isArray(p._variations) ? p._variations : []
  const { _variations: _omit, ...raw } = p
  void _omit

  return {
    external_id: String(p.id ?? ""),
    platform: "woocommerce",
    name: p.name ?? "",
    sku: p.sku || null,
    price: Number(p.price ?? 0),
    inventory_quantity: wooInventory(p, variations),
    status: p.status ?? null,
    image_url: p.images?.[0]?.src ?? null,
    raw,
  }
}

/**
 * Woo reports stock on whichever level manages it: the parent when manage_stock
 * is on, otherwise each variation — so a variable product's parent has
 * stock_quantity null even when its variations are stocked.
 *
 * Null means "not tracked" and must stay null: 0 would read as out of stock and
 * pull the product into the low/out-of-stock counters. Mirrors
 * PayloadNormalizer::wooInventory.
 */
function wooInventory(p: any, variations: any[]): number | null {
  if (p.stock_quantity !== undefined && p.stock_quantity !== null) return Math.trunc(Number(p.stock_quantity))

  let total: number | null = null
  for (const v of variations) {
    if (v?.stock_quantity !== undefined && v?.stock_quantity !== null) {
      total = (total ?? 0) + Math.trunc(Number(v.stock_quantity))
    }
  }
  return total
}

function bigcommerceProduct(p: any): CanonicalProduct {
  return {
    external_id: String(p.id ?? ""),
    platform: "bigcommerce",
    name: p.name ?? "",
    sku: p.sku || null,
    price: Number(p.price ?? 0),
    inventory_quantity: p.inventory_level !== undefined && p.inventory_level !== null ? Number(p.inventory_level) : null,
    status: (p.is_visible ?? true) ? "visible" : "hidden",
    image_url: p.primary_image?.url_standard ?? null,
    raw: p,
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function shopifyLineItems(items: any[]): LineItem[] {
  return items.map((i) => ({
    title: i.title ?? i.name ?? "",
    quantity: Number(i.quantity ?? 1),
    price: String(i.price ?? "0"),
  }))
}

function wooLineItems(items: any[]): LineItem[] {
  return items.map((i) => ({
    title: i.name ?? "",
    quantity: Number(i.quantity ?? 1),
    price: String(i.price ?? "0"),
  }))
}

function orderContext(order: CanonicalOrder, storeName: string): Record<string, string> {
  return {
    order_number: String(order.number ?? ""),
    order_total: String(order.total ?? ""),
    order_currency: String(order.currency ?? ""),
    order_status: String(order.status ?? ""),
    tracking_url: String(order.tracking_url ?? ""),
    tracking_number: String(order.tracking_number ?? ""),
    store_name: storeName,
  }
}

/**
 * Parse a platform date string into a Date, or null. Empty/unparseable input
 * must become null (never "now"), to avoid corrupting placed_at / abandoned_at
 * and the abandoned-cart conversion check.
 */
function parseDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || String(raw).trim() === "") return null
  const d = new Date(String(raw))
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Best-effort E.164 cleanup: keep a leading +, strip everything else non-digit.
 * Returns null for empty/unusable values so dedup falls back to email.
 */
export function cleanPhone(raw: unknown): string | null {
  if (!raw) return null
  const s = String(raw).trim()
  const plus = s.startsWith("+")
  const digits = s.replace(/\D+/g, "")
  if (digits === "") return null
  return (plus ? "+" : "") + digits
}
