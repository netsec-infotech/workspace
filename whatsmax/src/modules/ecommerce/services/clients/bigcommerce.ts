import type { StoreCredentials } from "../credentials"
import { httpRequest } from "./http"
import type { EcommerceClient, Raw, SimpleResult, TestResult } from "./types"

/**
 * BigCommerce client — TS port of Services/Clients/BigCommerceClient.php.
 *
 * Unlike Shopify/Woo, BigCommerce webhooks are lightweight references
 * ({scope, data:{id}}) — the full order/cart is fetched on receipt via
 * hydrateWebhook(). Orders use the v2 API; customers/carts/hooks use v3.
 * The store's "domain" column holds the BigCommerce store hash.
 */

export const BIGCOMMERCE_WEBHOOK_SCOPES = [
  "store/order/created",
  "store/order/statusUpdated",
  "store/cart/abandoned",
  "store/customer/created",
  "store/product/updated",
  "store/product/inventory/updated",
]

export class BigCommerceClient implements EcommerceClient {
  constructor(
    private readonly storeHash: string,
    private readonly credentials: StoreCredentials,
    private readonly webhookSecret: string | null = null
  ) {}

  private base(version: "v2" | "v3"): string {
    return `https://api.bigcommerce.com/stores/${this.storeHash}/${version}`
  }

  private headers(): Record<string, string> {
    return {
      "X-Auth-Token": this.credentials.get("access_token", ""),
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  private request(
    version: "v2" | "v3",
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    opts: { query?: Record<string, string | number | boolean>; json?: unknown } = {}
  ) {
    return httpRequest(`${this.base(version)}${path}`, {
      method,
      headers: this.headers(),
      query: opts.query,
      json: opts.json,
    })
  }

  async testConnection(): Promise<TestResult> {
    try {
      const resp = await this.request("v2", "GET", "/store")
      const store = resp.json as Raw
      if (resp.ok && store?.name) {
        return {
          ok: true,
          message: `Connected to ${(store.name as string) ?? this.storeHash}`,
          meta: { store_id: store.id ?? null, currency: store.currency ?? null },
        }
      }
      return { ok: false, message: String((store as { title?: string })?.title ?? "BigCommerce rejected the credentials.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async registerWebhooks(callbackUrl: string): Promise<SimpleResult> {
    let created = 0
    try {
      for (const scope of BIGCOMMERCE_WEBHOOK_SCOPES) {
        const resp = await this.request("v3", "POST", "/hooks", {
          json: {
            scope,
            destination: callbackUrl,
            is_active: true,
            headers: this.webhookSecret ? { "X-Webhook-Token": this.webhookSecret } : {},
          },
        })
        if (resp.status === 201) created++
      }
      return { ok: true, message: `Registered ${created} new webhook(s).` }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async deregisterWebhooks(callbackUrl: string): Promise<SimpleResult> {
    try {
      const resp = await this.request("v3", "GET", "/hooks")
      const hooks = (((resp.json as { data?: Raw[] })?.data) ?? []) as Raw[]
      let deleted = 0
      for (const hook of hooks) {
        if ((hook.destination as string) === callbackUrl && hook.id != null) {
          await this.request("v3", "DELETE", `/hooks/${hook.id}`)
          deleted++
        }
      }
      return { ok: true, message: `Removed ${deleted} webhook(s).` }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async fetchCustomers(cursor?: string | null): Promise<{ customers: Raw[]; next: string | null }> {
    const page = cursor ? Number(cursor) : 1
    const resp = await this.request("v3", "GET", "/customers", { query: { limit: 250, page } })
    if (!resp.ok) throw new Error(`BigCommerce customers fetch failed (HTTP ${resp.status}).`)

    const body = resp.json as { data?: Raw[]; meta?: { pagination?: { total_pages?: number } } }
    const totalPages = Number(body?.meta?.pagination?.total_pages ?? 1)
    return { customers: (body?.data ?? []) as Raw[], next: page < totalPages ? String(page + 1) : null }
  }

  async fetchOrder(externalId: string): Promise<Raw | null> {
    const resp = await this.request("v2", "GET", `/orders/${externalId}`)
    if (!resp.ok || !resp.json) return null
    const order = resp.json as Raw
    order._products = await this.fetchOrderProducts(externalId)
    return order
  }

  async fetchOrders(cursor?: string | null): Promise<{ orders: Raw[]; next: string | null }> {
    const page = cursor ? Number(cursor) : 1
    const limit = 250
    const resp = await this.request("v2", "GET", "/orders", { query: { limit, page } })
    if (!resp.ok) throw new Error(`BigCommerce orders fetch failed (HTTP ${resp.status}).`)

    // v2 returns 204 (no body) once the page range is exceeded — that's the end.
    const orders = ((resp.json as Raw[]) ?? []) as Raw[]
    return { orders, next: orders.length === limit ? String(page + 1) : null }
  }

  async fetchProducts(cursor?: string | null): Promise<{ products: Raw[]; next: string | null }> {
    const page = cursor ? Number(cursor) : 1
    const resp = await this.request("v3", "GET", "/catalog/products", {
      query: { limit: 250, page, include: "primary_image" },
    })
    if (!resp.ok) throw new Error(`BigCommerce products fetch failed (HTTP ${resp.status}).`)

    const body = resp.json as { data?: Raw[]; meta?: { pagination?: { total_pages?: number } } }
    const totalPages = Number(body?.meta?.pagination?.total_pages ?? 1)
    return { products: (body?.data ?? []) as Raw[], next: page < totalPages ? String(page + 1) : null }
  }

  async fetchRecentOrdersForContact(email: string | null, _phone: string | null, limit = 5): Promise<Raw[]> {
    if (!email) return []
    const resp = await this.request("v2", "GET", "/orders", { query: { email, limit } })
    return resp.ok && resp.json ? ((resp.json as Raw[]) ?? []) : []
  }

  async fulfillOrder(externalId: string, _trackingNumber?: string | null, _trackingUrl?: string | null): Promise<SimpleResult> {
    try {
      // status_id 2 = "Shipped" in BigCommerce's default status set.
      const resp = await this.request("v2", "PUT", `/orders/${externalId}`, { json: { status_id: 2 } })
      return resp.ok
        ? { ok: true, message: "Order marked shipped." }
        : { ok: false, message: String((resp.json as { title?: string })?.title ?? "BigCommerce rejected the update.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  /**
   * Hydrate a lightweight BigCommerce webhook into a canonical event + full payload.
   */
  async hydrateWebhook(scope: string, data: Raw): Promise<{ event: string; payload: Raw } | null> {
    const id = String(data.id ?? "")
    if (id === "") return null

    switch (scope) {
      case "store/order/created":
        return this.hydrateOrder(id, "order.placed")
      case "store/order/statusUpdated":
        return this.hydrateOrder(id, null)
      case "store/cart/abandoned":
        return this.hydrateCart(id)
      case "store/customer/created":
        return this.hydrateCustomer(id)
      case "store/product/updated":
      case "store/product/inventory/updated":
        return this.hydrateProduct(id)
      default:
        return null
    }
  }

  private async hydrateOrder(id: string, forcedEvent: string | null): Promise<{ event: string; payload: Raw } | null> {
    const order = await this.fetchOrder(id)
    if (!order) return null
    // Non-terminal status maps to 'order.updated' (matches no automation trigger)
    // so the local row stays in sync instead of being dropped.
    const event = forcedEvent ?? this.eventFromStatus(String(order.status ?? "")) ?? "order.updated"
    return { event, payload: order }
  }

  private async hydrateCart(id: string): Promise<{ event: string; payload: Raw } | null> {
    const resp = await this.request("v3", "GET", `/carts/${id}`)
    const cart = ((resp.json as { data?: Raw })?.data) ?? null
    if (!resp.ok || !cart) return null
    cart._recovery_url = await this.createCartRecoveryUrl(id)
    return { event: "cart.abandoned", payload: cart }
  }

  private async hydrateCustomer(id: string): Promise<{ event: string; payload: Raw } | null> {
    const resp = await this.request("v3", "GET", "/customers", { query: { "id:in": id } })
    const customer = resp.ok ? ((resp.json as { data?: Raw[] })?.data?.[0] ?? null) : null
    if (!customer) return null
    return { event: "customer.created", payload: customer }
  }

  private async hydrateProduct(id: string): Promise<{ event: string; payload: Raw } | null> {
    const resp = await this.request("v3", "GET", `/catalog/products/${id}`, { query: { include: "primary_image" } })
    const product = resp.ok ? ((resp.json as { data?: Raw })?.data ?? null) : null
    if (!product) return null
    return { event: "product.updated", payload: product }
  }

  /**
   * Map a BigCommerce order status to a canonical lifecycle event, or null for
   * non-terminal statuses (avoids duplicate triggers on updates).
   */
  private eventFromStatus(status: string): string | null {
    if (["Shipped", "Completed", "Partially Shipped"].includes(status)) return "order.fulfilled"
    if (["Cancelled", "Refunded", "Declined"].includes(status)) return "order.cancelled"
    return null
  }

  private async fetchOrderProducts(orderId: string): Promise<Raw[]> {
    const resp = await this.request("v2", "GET", `/orders/${orderId}/products`)
    return resp.ok && resp.json ? ((resp.json as Raw[]) ?? []) : []
  }

  private async createCartRecoveryUrl(cartId: string): Promise<string | null> {
    try {
      const resp = await this.request("v3", "POST", `/carts/${cartId}/redirect_urls`, {})
      return resp.ok ? ((resp.json as { data?: { checkout_url?: string } })?.data?.checkout_url ?? null) : null
    } catch {
      return null
    }
  }
}
