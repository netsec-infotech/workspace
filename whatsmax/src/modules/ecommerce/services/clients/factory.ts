import { decryptJson } from "@/lib/crypto"
import { StoreCredentials } from "../credentials"
import { ShopifyClient } from "./shopify"
import { WooClient } from "./woo"
import { BigCommerceClient } from "./bigcommerce"
import type { EcommerceClient } from "./types"

/** Store row fields needed to construct a client. `credentials` is encrypted. */
export interface StoreForClient {
  platform: string
  domain: string
  credentials: string | null
  webhook_secret: string | null
}

/**
 * Build the correct connector for a store — TS port of StoreClientFactory.php.
 * Decrypts the store's stored credentials into a typed StoreCredentials.
 */
export function clientForStore(store: StoreForClient): EcommerceClient {
  const creds = new StoreCredentials(decryptJson<Record<string, unknown>>(store.credentials) ?? {})

  switch (store.platform) {
    case "shopify":
      return new ShopifyClient(store.domain, creds)
    case "woocommerce":
      return new WooClient(store.domain, creds, store.webhook_secret)
    case "bigcommerce":
      return new BigCommerceClient(store.domain, creds, store.webhook_secret)
    default:
      throw new Error(`Unsupported platform: ${store.platform}`)
  }
}
