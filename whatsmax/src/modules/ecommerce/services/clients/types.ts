/**
 * Canonical connector contract — the TS port of EcommerceClientInterface.php.
 * Raw platform payloads are typed loosely; PayloadNormalizer maps them to the
 * canonical order/product/cart/customer shapes.
 */

export type Raw = Record<string, unknown>

export interface TestResult {
  ok: boolean
  message: string
  meta?: Record<string, unknown>
}

export interface SimpleResult {
  ok: boolean
  message: string
}

export interface EcommerceClient {
  /** Verify credentials; also returns store meta (currency, plan, id). */
  testConnection(): Promise<TestResult>

  /** Register the store's webhooks pointing at callbackUrl. */
  registerWebhooks(callbackUrl: string): Promise<SimpleResult>

  /** Best-effort removal of previously-registered webhooks (on disconnect). */
  deregisterWebhooks(callbackUrl: string): Promise<SimpleResult>

  /** A page of customers. `next` is an opaque cursor or null at the end. */
  fetchCustomers(cursor?: string | null): Promise<{ customers: Raw[]; next: string | null }>

  /** A single raw order payload, or null when not found. */
  fetchOrder(externalId: string): Promise<Raw | null>

  /** A page of recent orders (initial backfill). */
  fetchOrders(cursor?: string | null): Promise<{ orders: Raw[]; next: string | null }>

  /** A page of products + inventory. */
  fetchProducts(cursor?: string | null): Promise<{ products: Raw[]; next: string | null }>

  /** Recent orders for a contact identified by email/phone. */
  fetchRecentOrdersForContact(email: string | null, phone: string | null, limit?: number): Promise<Raw[]>

  /** Mark an order fulfilled/shipped on the platform, optionally with tracking. */
  fulfillOrder(externalId: string, trackingNumber?: string | null, trackingUrl?: string | null): Promise<SimpleResult>

  /**
   * BigCommerce only: hydrate a lightweight webhook reference into a canonical
   * event + full payload. Undefined on Shopify/Woo (their payloads are full).
   */
  hydrateWebhook?(scope: string, data: Raw): Promise<{ event: string; payload: Raw } | null>
}
