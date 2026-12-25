import { env } from "@/lib/env"
import type { StoreCredentials } from "../credentials"
import { httpRequest, type HttpResponse } from "./http"
import type { EcommerceClient, Raw, SimpleResult, TestResult } from "./types"

/**
 * WooCommerce REST API client — TS port of Services/Clients/WooClient.php.
 * Auth is HTTP Basic (consumer key/secret); pagination is page-number based
 * (cursor is the next page number as a string), bounded by X-WP-TotalPages.
 */

export const WOO_WEBHOOK_TOPICS = ["order.created", "order.updated", "product.updated"]

/** Woo caps per_page at 100. */
const PER_PAGE = 100

/** Concurrent variation lookups per batch — bounded so a large page stays inside the job timeout. */
const VARIATION_CONCURRENCY = 10

export class WooClient implements EcommerceClient {
  constructor(
    private readonly baseUrl: string,
    private readonly credentials: StoreCredentials,
    private readonly webhookSecret: string | null = null
  ) {}

  private root(): string {
    return `${this.baseUrl.replace(/\/$/, "")}/wp-json/wc/v3`
  }

  private request(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    opts: { query?: Record<string, string | number | boolean>; json?: unknown } = {}
  ) {
    return httpRequest(`${this.root()}${path}`, {
      method,
      basicAuth: { username: this.credentials.consumerKey(), password: this.credentials.consumerSecret() },
      query: opts.query,
      json: opts.json,
    })
  }

  /**
   * Resolve the next page cursor for a paged collection response.
   *
   * Woo advertises the page count in X-WP-TotalPages, but security plugins
   * (Wordfence, iThemes) and some reverse proxies strip X-WP-* response headers.
   * Trusting the header alone then yields totalPages=1 and silently truncates the
   * import to its first 100 rows. Fall back to the page size: a full page means
   * there is probably another one. Mirrors WooClient::nextPage.
   */
  private nextPage(resp: HttpResponse, page: number, items: Raw[]): string | null {
    const totalPages = Number(resp.headers.get("x-wp-totalpages") || 0) || 0
    const hasNext = totalPages > 0 ? page < totalPages : items.length >= PER_PAGE
    return hasNext ? String(page + 1) : null
  }

  async testConnection(): Promise<TestResult> {
    try {
      // products?per_page=1 is the cheapest authenticated read on every Woo store.
      const resp = await this.request("GET", "/products", { query: { per_page: 1 } })
      if (resp.ok) {
        const currency = await this.fetchCurrency()
        return {
          ok: true,
          message: `Connected to ${this.baseUrl}`,
          meta: currency !== null ? { currency } : {},
        }
      }
      return { ok: false, message: String((resp.json as { message?: string })?.message ?? "WooCommerce rejected the API keys.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }

  /**
   * Store currency, used to label product prices in the UI. Best-effort: a
   * restricted key or a locked-down store can reject /settings, which must not
   * fail an otherwise working connection.
   */
  private async fetchCurrency(): Promise<string | null> {
    try {
      const resp = await this.request("GET", "/settings/general/woocommerce_currency")
      const value = (resp.json as { value?: unknown } | null)?.value
      return resp.ok && typeof value === "string" && value !== "" ? value : null
    } catch {
      return null
    }
  }

  async registerWebhooks(callbackUrl: string): Promise<SimpleResult> {
    let created = 0
    try {
      for (const topic of WOO_WEBHOOK_TOPICS) {
        const resp = await this.request("POST", "/webhooks", {
          json: {
            // config("app.name") in Laravel — never a hardcoded brand.
            name: `${env.appName} ${topic}`,
            topic,
            delivery_url: callbackUrl,
            secret: this.webhookSecret,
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
      const resp = await this.request("GET", "/webhooks", { query: { per_page: 100 } })
      const hooks = ((resp.json as Raw[]) ?? []) as Raw[]
      let deleted = 0
      for (const hook of hooks) {
        if ((hook.delivery_url as string) === callbackUrl && hook.id != null) {
          await this.request("DELETE", `/webhooks/${hook.id}`, { query: { force: true } })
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
    const resp = await this.request("GET", "/customers", { query: { per_page: PER_PAGE, page } })
    if (!resp.ok) throw new Error(`WooCommerce customers fetch failed (HTTP ${resp.status}).`)

    const customers = asList(resp.json)
    return { customers, next: this.nextPage(resp, page, customers) }
  }

  async fetchOrder(externalId: string): Promise<Raw | null> {
    const resp = await this.request("GET", `/orders/${externalId}`)
    return resp.ok ? ((resp.json as Raw) ?? null) : null
  }

  async fetchOrders(cursor?: string | null): Promise<{ orders: Raw[]; next: string | null }> {
    const page = cursor ? Number(cursor) : 1
    const resp = await this.request("GET", "/orders", { query: { per_page: PER_PAGE, page } })
    if (!resp.ok) throw new Error(`WooCommerce orders fetch failed (HTTP ${resp.status}).`)

    const orders = asList(resp.json)
    return { orders, next: this.nextPage(resp, page, orders) }
  }

  async fetchProducts(cursor?: string | null): Promise<{ products: Raw[]; next: string | null }> {
    const page = cursor ? Number(cursor) : 1
    const resp = await this.request("GET", "/products", {
      query: {
        per_page: PER_PAGE,
        page,
        // Woo's REST default is status=any, which imports drafts, pending and
        // private products that aren't live on the storefront. The synced
        // catalog is what we show and share with customers — publish only.
        status: "publish",
      },
    })
    if (!resp.ok) throw new Error(`WooCommerce products fetch failed (HTTP ${resp.status}).`)

    const products = asList(resp.json)
    return { products: await this.attachVariations(products), next: this.nextPage(resp, page, products) }
  }

  /**
   * Attach each variable product's variations as `_variations`.
   *
   * A variable product's parent record carries no usable stock (Woo tracks it per
   * variation, so stock_quantity is null). Without the variations, every variable
   * product syncs with blank inventory. Mirrors WooClient::attachVariations.
   */
  private async attachVariations(products: Raw[]): Promise<Raw[]> {
    const ids: number[] = []
    for (const p of products) {
      if (p.type === "variable" && p.id) ids.push(Number(p.id))
    }
    if (ids.length === 0) return products

    const byId = new Map<number, Raw[]>()
    for (let i = 0; i < ids.length; i += VARIATION_CONCURRENCY) {
      const chunk = ids.slice(i, i + VARIATION_CONCURRENCY)
      const responses = await Promise.allSettled(
        chunk.map((id) => this.request("GET", `/products/${id}/variations`, { query: { per_page: PER_PAGE } }))
      )
      responses.forEach((result, idx) => {
        // A failed lookup is skipped — the product still syncs, just without
        // aggregated stock, which is the pre-hydration behavior.
        if (result.status === "fulfilled" && result.value.ok) {
          byId.set(chunk[idx], asList(result.value.json))
        }
      })
    }

    return products.map((p) => {
      const variations = byId.get(Number(p.id ?? 0))
      return variations ? { ...p, _variations: variations } : p
    })
  }

  /**
   * Hydrate a single raw product payload (webhook path), so a product.updated
   * delivery for a variable product reports the same aggregated stock a full
   * sync would, instead of blanking it. Mirrors WooClient::hydrateProduct.
   */
  async hydrateProduct(product: Raw): Promise<Raw> {
    return (await this.attachVariations([product]))[0] ?? product
  }

  async fetchRecentOrdersForContact(email: string | null, _phone: string | null, limit = 5): Promise<Raw[]> {
    if (!email) return []
    const resp = await this.request("GET", "/orders", { query: { search: email, per_page: limit } })
    return resp.ok ? (((resp.json as Raw[]) ?? []) as Raw[]) : []
  }

  async fulfillOrder(externalId: string, trackingNumber?: string | null, trackingUrl?: string | null): Promise<SimpleResult> {
    try {
      const payload: Raw = { status: "completed" }
      if (trackingNumber) {
        // Surfaces in order meta; shipment-tracking plugins read these keys.
        payload.meta_data = [
          { key: "_tracking_number", value: trackingNumber },
          { key: "_tracking_url", value: trackingUrl ?? "" },
        ]
      }
      const resp = await this.request("PUT", `/orders/${externalId}`, { json: payload })
      return resp.ok
        ? { ok: true, message: "Order marked completed." }
        : { ok: false, message: String((resp.json as { message?: string })?.message ?? "WooCommerce rejected the update.") }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  }
}

function asList(json: unknown): Raw[] {
  return Array.isArray(json) ? (json as Raw[]) : []
}
