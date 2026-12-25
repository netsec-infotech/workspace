import crypto from "crypto"

/**
 * Pure (no DB / no network) verification helpers for the ecommerce OAuth flows —
 * split out of oauth.ts so they are unit-testable. Mirrors
 * EcommerceOAuthManager::shopifyVerifyHmac and the state check in
 * EcommerceOAuthController::shopifyCallback.
 */

/** Verify the HMAC Shopify appends to OAuth/redirect query params. */
export function shopifyHmacValid(query: Record<string, string>, secret: string | null | undefined): boolean {
  const hmac = query.hmac ?? ""
  if (!secret || hmac === "") return false

  const params = { ...query }
  delete params.hmac
  delete params.signature

  const message = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&")

  const computed = crypto.createHmac("sha256", secret).update(message).digest("hex")
  const a = Buffer.from(computed)
  const b = Buffer.from(hmac)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export interface ShopifyOAuthState {
  state: string
  shop: string
  workspace: number
}

/**
 * The callback is only honoured for the exact (state, shop) pair this browser
 * started with — blocks CSRF and a swapped `shop` param.
 */
export function shopifyStateValid(
  stored: Partial<ShopifyOAuthState> | null | undefined,
  state: string,
  shop: string
): stored is ShopifyOAuthState {
  if (!stored?.state || !stored.shop || !stored.workspace) return false
  if (state === "" || shop === "") return false
  const a = Buffer.from(stored.state)
  const b = Buffer.from(state)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false
  return stored.shop === shop
}
