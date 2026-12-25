import type { StoreCredentials } from "../credentials"
import { httpRequest } from "./http"
import type { EcommerceClient, Raw, SimpleResult, TestResult } from "./types"

/**
 * Shopify Admin API client — TS port of Services/Clients/ShopifyClient.php.
 *
 * Orders/customers/fulfillment use the REST Admin API; products are read via the
 * GraphQL Admin API (REST product endpoints are removed in the new product
 * model) and reshaped into the REST-style payload PayloadNormalizer consumes.
 */

// Keep within Shopify's ~12-month version support window.
const API_VERSION = "2025-10"

/** Webhook topics this integration subscribes to. */
export const SHOPIFY_WEBHOOK_TOPICS = [
  "orders/create",
  "orders/fulfilled",
  "orders/cancelled",
  "checkouts/create",
  "products/update",
]

export class ShopifyClient implements EcommerceClient {
  constructor(
    private readonly domain: string,
    private readonly credentials: StoreCredentials
  ) {}

  private baseUrl(): string {
    return `https://${this.domain}/admin/api/${API_VERSION}`
  }

  private headers(): Record<string, string> {
    return {
      "X-Shopify-Access-Token": this.credentials.accessToken(),
      Accept: "application/json",
    }
  }

  /**
   * Shopify pagination cursors are absolute Link-header URLs. When a cursor is
   * present it is already a full URL; otherwise build one from a REST path.
   */
  private async get(pathOrUrl: string, query?: Record<string, string | number>) {
    const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${this.baseUrl()}${pathOrUrl}`
    return httpRequest(url, { method: "GET", headers: this.headers(), query })
  }

  private async post(path: string, json: unknown) {
    return httpRequest(`${this.baseUrl()}${path}`, { method: "POST", headers: this.headers(), json })
  }

  async testConnection(): Promise<TestResult> {
    try {
      const resp = await this.get("/shop.json")
      const body = resp.json as { shop?: Raw; errors?: unknown }
      if (resp.ok && body?.shop) {
        const shop = body.shop
        return {
          ok: true,
          message: `Connected to ${(shop.name as string) ?? this.domain}`,
          meta: {
            shop_id: shop.id ?? null,
            currency: shop.currency ?? null,
            plan: shop.plan_name ?? null,
          },
        }
      }
      return { ok: false, message: String(body?.errors ?? "Shopify rejected the access token.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async registerWebhooks(callbackUrl: string): Promise<SimpleResult> {
    let created = 0
    try {
      for (const topic of SHOPIFY_WEBHOOK_TOPICS) {
        const resp = await this.post("/webhooks.json", {
          webhook: { topic, address: callbackUrl, format: "json" },
        })
        // 201 created; 422 means it already exists — both acceptable.
        if (resp.status === 201) created++
      }
      return { ok: true, message: `Registered ${created} new webhook(s).` }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async deregisterWebhooks(callbackUrl: string): Promise<SimpleResult> {
    try {
      const resp = await this.get("/webhooks.json", { limit: 250 })
      const hooks = ((resp.json as { webhooks?: Raw[] })?.webhooks ?? []) as Raw[]
      let deleted = 0
      for (const hook of hooks) {
        if ((hook.address as string) === callbackUrl && hook.id != null) {
          await httpRequest(`${this.baseUrl()}/webhooks/${hook.id}.json`, {
            method: "DELETE",
            headers: this.headers(),
          })
          deleted++
        }
      }
      return { ok: true, message: `Removed ${deleted} webhook(s).` }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  async fetchCustomers(cursor?: string | null): Promise<{ customers: Raw[]; next: string | null }> {
    const resp = cursor
      ? await this.get(cursor)
      : await this.get("/customers.json", { limit: 250 })

    if (!resp.ok) {
      throw new Error(`Shopify customers fetch failed (HTTP ${resp.status}).`)
    }

    return {
      customers: ((resp.json as { customers?: Raw[] })?.customers ?? []) as Raw[],
      next: this.nextPageInfo(resp.headers.get("link")),
    }
  }

  async fetchOrder(externalId: string): Promise<Raw | null> {
    const resp = await this.get(`/orders/${externalId}.json`)
    return resp.ok ? (((resp.json as { order?: Raw })?.order ?? null) as Raw | null) : null
  }

  async fetchOrders(cursor?: string | null): Promise<{ orders: Raw[]; next: string | null }> {
    const resp = cursor
      ? await this.get(cursor)
      : await this.get("/orders.json", { status: "any", limit: 250 })

    if (!resp.ok) {
      throw new Error(`Shopify orders fetch failed (HTTP ${resp.status}).`)
    }

    return {
      orders: ((resp.json as { orders?: Raw[] })?.orders ?? []) as Raw[],
      next: this.nextPageInfo(resp.headers.get("link")),
    }
  }

  /**
   * Fetch a page of products via the GraphQL Admin API, reshaping each node into
   * the REST-style payload PayloadNormalizer.mapProduct("shopify", ...) consumes.
   * `cursor` is the GraphQL endCursor (opaque), not a Link-header URL.
   */
  async fetchProducts(cursor?: string | null): Promise<{ products: Raw[]; next: string | null }> {
    const query = `
      query ($cursor: String) {
        products(first: 100, after: $cursor) {
          edges {
            node {
              id
              title
              handle
              onlineStoreUrl
              status
              totalInventory
              featuredImage { url }
              variants(first: 1) { edges { node { sku price } } }
            }
          }
          pageInfo { hasNextPage endCursor }
        }
      }`

    const resp = await this.post("/graphql.json", { query, variables: { cursor: cursor ?? null } })
    const body = resp.json as {
      data?: { products?: { edges?: { node?: Raw }[]; pageInfo?: { hasNextPage?: boolean; endCursor?: string } } }
      errors?: { message?: string }[]
    }

    // GraphQL returns HTTP 200 even for query/permission errors — inspect the body.
    if (!resp.ok || body?.errors) {
      const detail = body?.errors?.[0]?.message ?? `HTTP ${resp.status}`
      throw new Error(`Shopify products fetch failed (${detail}).`)
    }

    const connection = body?.data?.products ?? {}
    const pageInfo = connection.pageInfo ?? {}
    const edges = connection.edges ?? []

    return {
      products: edges.map((edge) => this.reshapeProduct(edge.node ?? {})),
      next: pageInfo.hasNextPage ? (pageInfo.endCursor ?? null) : null,
    }
  }

  /**
   * Reshape a GraphQL product node into the REST-style array PayloadNormalizer
   * expects: numeric id (matching webhook payload id), lowercase status, and a
   * single synthetic variant carrying sku/price + store-wide total inventory.
   */
  private reshapeProduct(node: Raw): Raw {
    const variantEdges =
      ((node.variants as Raw)?.edges as { node?: Raw }[] | undefined) ?? []
    const variant = variantEdges[0]?.node ?? {}
    const gid = String(node.id ?? "")

    return {
      id: gid.includes("/") ? gid.slice(gid.lastIndexOf("/") + 1) : gid,
      title: node.title ?? "",
      handle: node.handle ?? null,
      online_store_url: node.onlineStoreUrl ?? null,
      status: String(node.status ?? "").toLowerCase(),
      image: { src: (node.featuredImage as Raw)?.url ?? null },
      variants: [
        {
          sku: (variant as Raw).sku ?? null,
          price: (variant as Raw).price ?? null,
          inventory_quantity: node.totalInventory ?? null,
        },
      ],
    }
  }

  async fetchRecentOrdersForContact(email: string | null, _phone: string | null, limit = 5): Promise<Raw[]> {
    if (!email) return []
    const resp = await this.get("/orders.json", { email, status: "any", limit })
    return resp.ok ? (((resp.json as { orders?: Raw[] })?.orders ?? []) as Raw[]) : []
  }

  async fulfillOrder(externalId: string, trackingNumber?: string | null, trackingUrl?: string | null): Promise<SimpleResult> {
    try {
      // Fulfillment Orders API: find open fulfillment orders, then fulfill them.
      const foResp = await this.get(`/orders/${externalId}/fulfillment_orders.json`)
      const fulfillmentOrders = (((foResp.json as { fulfillment_orders?: Raw[] })?.fulfillment_orders ?? []) as Raw[])
        .filter((fo) => ["open", "in_progress"].includes(String(fo.status)))
        .map((fo) => fo.id)

      if (fulfillmentOrders.length === 0) {
        return { ok: false, message: "No open fulfillment orders found." }
      }

      const trackingInfo: Record<string, string> = {}
      if (trackingNumber) trackingInfo.number = trackingNumber
      if (trackingUrl) trackingInfo.url = trackingUrl

      const resp = await this.post("/fulfillments.json", {
        fulfillment: {
          line_items_by_fulfillment_order: fulfillmentOrders.map((id) => ({ fulfillment_order_id: id })),
          tracking_info: trackingInfo,
          notify_customer: false,
        },
      })

      return resp.ok
        ? { ok: true, message: "Fulfillment created." }
        : { ok: false, message: String((resp.json as { errors?: unknown })?.errors ?? "Shopify rejected the fulfillment.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  /** Extract Shopify's cursor-based pagination URL from the Link header. */
  private nextPageInfo(linkHeader: string | null): string | null {
    if (!linkHeader || !linkHeader.includes('rel="next"')) return null
    for (const part of linkHeader.split(",")) {
      if (part.includes('rel="next"')) {
        const m = part.match(/<([^>]+)>/)
        if (m) return m[1]
      }
    }
    return null
  }
}
