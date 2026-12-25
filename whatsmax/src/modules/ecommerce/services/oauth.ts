import { resolveOAuthClient } from "@/modules/integrations/credential-resolver"
import { env } from "@/lib/env"
import { httpRequest } from "./clients/http"
import { shopifyHmacValid } from "./oauth-signature"

/**
 * Builds OAuth authorization URLs and performs token exchange for the three
 * commerce platforms — TS port of Services/OAuth/EcommerceOAuthManager.php.
 *
 * App (client) credentials are resolved system-wide through the credential
 * resolver (`oauth_shopify` / `oauth_bigcommerce`). WooCommerce needs none —
 * it uses its built-in /wc-auth authorize endpoint.
 */

export const SHOPIFY_SCOPES =
  "read_orders,write_orders,read_customers,read_products,read_checkouts,read_fulfillments,write_fulfillments"

export const BIGCOMMERCE_SCOPES =
  "store_v2_orders store_v2_customers_read_only store_v2_products store_v2_information_read_only store_cart_read_only store_webhooks"

interface OAuthCreds {
  clientId: string
  clientSecret: string
}

/**
 * OAuth client id/secret for "shopify" | "bigcommerce" via the central
 * credential resolver (provider `oauth_<network>`, legacy slugs honoured).
 */
async function resolveOAuthCreds(network: string): Promise<OAuthCreds | null> {
  const creds = await resolveOAuthClient(network)
  return creds ? { clientId: creds.clientId, clientSecret: creds.clientSecret } : null
}

// ── OAuth callback URLs (Next.js routes) ─────────────────────────────────────

function base(): string {
  return env.appUrl.replace(/\/$/, "")
}

export function shopifyCallbackUrl(): string {
  return `${base()}/api/app/ecommerce/oauth/shopify/callback`
}

export function bigcommerceCallbackUrl(): string {
  return `${base()}/api/app/ecommerce/oauth/bigcommerce/callback`
}

/** Server-to-server key exchange (Woo POSTs the API keys here). */
export function wooKeyCallbackUrl(): string {
  return `${base()}/api/app/ecommerce/oauth/woocommerce/callback`
}

/** Browser landing after the merchant approves in WooCommerce. */
export function wooReturnUrl(): string {
  return `${base()}/app/ecommerce/stores?woo=return`
}

// ── Shopify ──────────────────────────────────────────────────────────────────

export async function shopifyAuthUrl(shop: string, state: string): Promise<string> {
  const creds = await resolveOAuthCreds("shopify")
  if (!creds) throw new Error("Shopify OAuth is not configured.")

  const params = new URLSearchParams({
    client_id: creds.clientId,
    scope: SHOPIFY_SCOPES,
    redirect_uri: shopifyCallbackUrl(),
    state,
  })
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`
}

/** Verify the HMAC Shopify appends to OAuth/redirect query params. */
export async function shopifyVerifyHmac(query: Record<string, string>): Promise<boolean> {
  const creds = await resolveOAuthCreds("shopify")
  return shopifyHmacValid(query, creds?.clientSecret)
}

export async function shopifyExchange(shop: string, code: string): Promise<string | null> {
  const creds = await resolveOAuthCreds("shopify")
  if (!creds) return null

  const resp = await httpRequest(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    json: { client_id: creds.clientId, client_secret: creds.clientSecret, code },
  })
  return resp.ok ? ((resp.json as { access_token?: string })?.access_token ?? null) : null
}

// ── WooCommerce ──────────────────────────────────────────────────────────────

export function wooAuthUrl(storeUrl: string, userId: string): string {
  const params = new URLSearchParams({
    app_name: env.appName,
    scope: "read_write",
    user_id: userId,
    return_url: wooReturnUrl(),
    callback_url: wooKeyCallbackUrl(),
  })
  return `${storeUrl.replace(/\/$/, "")}/wc-auth/v1/authorize?${params.toString()}`
}

// ── BigCommerce ──────────────────────────────────────────────────────────────

export async function bigcommerceExchange(
  code: string,
  scope: string,
  context: string
): Promise<{ access_token: string; store_hash: string } | null> {
  const creds = await resolveOAuthCreds("bigcommerce")
  if (!creds) return null

  const resp = await httpRequest("https://login.bigcommerce.com/oauth2/token", {
    method: "POST",
    json: {
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      scope,
      grant_type: "authorization_code",
      redirect_uri: bigcommerceCallbackUrl(),
      context,
    },
  })

  const body = resp.json as { access_token?: string; context?: string }
  if (!resp.ok || !body?.access_token) return null

  return {
    access_token: body.access_token,
    store_hash: String(body.context ?? context).replace("stores/", ""),
  }
}
