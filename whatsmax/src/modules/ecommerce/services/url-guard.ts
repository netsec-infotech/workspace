import { isPublicIp, resolveHost } from "@/lib/ssrf-guard"

/**
 * Validates user-supplied store identifiers before any outbound HTTP request to
 * prevent SSRF (pointing a "store" at internal / cloud-metadata addresses) and
 * host injection. TS port of Services/StoreUrlGuard.php.
 *
 * - Shopify: must be a bare *.myshopify.com host (always public).
 * - BigCommerce: the store hash must be lowercase alphanumeric.
 * - WooCommerce: an arbitrary http(s) URL — the host is resolved and rejected if
 *   any A/AAAA record maps to a private / loopback / link-local / reserved range.
 *
 * Returns an error string when invalid, or null when safe.
 */
export async function validateStoreUrl(platform: string, domain: string): Promise<string | null> {
  switch (platform) {
    case "shopify":
      return validateShopify(domain)
    case "bigcommerce":
      return validateBigCommerce(domain)
    case "woocommerce":
      return validateWoo(domain)
    default:
      return "Unsupported platform."
  }
}

function validateShopify(domain: string): string | null {
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain)
    ? null
    : "Shopify domain must be your store's *.myshopify.com address."
}

function validateBigCommerce(hash: string): string | null {
  return /^[a-z0-9]+$/i.test(hash)
    ? null
    : "BigCommerce store hash is invalid (expected the alphanumeric code from your API path)."
}

async function validateWoo(url: string): Promise<string | null> {
  if (!/^https?:\/\//i.test(url)) {
    return "Store URL must start with http:// or https://."
  }

  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    return "Store URL is not a valid URL."
  }
  if (!host) return "Store URL is not a valid URL."

  const ips = await resolveHost(host)
  if (ips.length === 0) {
    return "Store URL host could not be resolved."
  }

  for (const ip of ips) {
    if (!isPublicIp(ip)) {
      return "Store URL must point to a public host (private/internal addresses are blocked)."
    }
  }

  return null
}
