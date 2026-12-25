/**
 * Thin typed accessor over a store's decrypted credentials map — the TS port of
 * Services/Credentials/StoreCredentials.php.
 */
export class StoreCredentials {
  constructor(private readonly data: Record<string, unknown>) {}

  get(key: string, fallback = ""): string {
    const v = this.data[key]
    return v === undefined || v === null ? fallback : String(v)
  }

  // Shopify
  accessToken(): string {
    return this.get("access_token", "")
  }

  // WooCommerce
  consumerKey(): string {
    return this.get("consumer_key", "")
  }

  consumerSecret(): string {
    return this.get("consumer_secret", "")
  }
}
