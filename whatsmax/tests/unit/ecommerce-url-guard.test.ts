import { describe, it, expect } from "vitest"
import { validateStoreUrl } from "@/modules/ecommerce/services/url-guard"

/**
 * SSRF guard for tenant-supplied store URLs. This is the only thing stopping a
 * tenant pointing a "WooCommerce store" at 169.254.169.254 and having the
 * server fetch cloud instance credentials on their behalf.
 *
 * A null return means "allowed" — so any test that expects a block asserts on a
 * non-null message.
 */

const blocked = async (platform: string, value: string) => {
  const result = await validateStoreUrl(platform, value)
  expect(result, `${platform} ${value} should have been blocked`).not.toBeNull()
  return result
}

const allowed = async (platform: string, value: string) => {
  const result = await validateStoreUrl(platform, value)
  expect(result, `${platform} ${value} should have been allowed`).toBeNull()
}

describe("ecommerce/url-guard shopify", () => {
  it("accepts a bare *.myshopify.com host", async () => {
    await allowed("shopify", "acme.myshopify.com")
    await allowed("shopify", "acme-store-2.myshopify.com")
    await allowed("shopify", "ACME.MYSHOPIFY.COM")
  })

  it("rejects any other host", async () => {
    await blocked("shopify", "evil.test")
    await blocked("shopify", "acme.myshopify.com.evil.test")
    await blocked("shopify", "myshopify.com")
    await blocked("shopify", "")
  })

  it("rejects a URL rather than a bare host", async () => {
    await blocked("shopify", "https://acme.myshopify.com")
    await blocked("shopify", "acme.myshopify.com/admin")
  })
})

describe("ecommerce/url-guard bigcommerce", () => {
  it("accepts an alphanumeric store hash", async () => {
    await allowed("bigcommerce", "abc123")
    await allowed("bigcommerce", "ABC123")
  })

  it("rejects a hash with path or protocol characters", async () => {
    await blocked("bigcommerce", "abc-123")
    await blocked("bigcommerce", "abc/123")
    await blocked("bigcommerce", "../etc/passwd")
    await blocked("bigcommerce", "")
  })
})

describe("ecommerce/url-guard woocommerce", () => {
  it("requires an http(s) scheme", async () => {
    await blocked("woocommerce", "store.example.com")
    await blocked("woocommerce", "ftp://store.example.com")
    await blocked("woocommerce", "file:///etc/passwd")
    await blocked("woocommerce", "gopher://x.test")
  })

  it("rejects an unparsable URL", async () => {
    await blocked("woocommerce", "http://")
  })

  it("blocks loopback addresses", async () => {
    await blocked("woocommerce", "http://127.0.0.1/wp-json")
    await blocked("woocommerce", "http://127.1.2.3/")
    await blocked("woocommerce", "http://[::1]/")
  })

  it("blocks the cloud metadata endpoint", async () => {
    const msg = await blocked("woocommerce", "http://169.254.169.254/latest/meta-data/")
    expect(msg).toMatch(/public host/i)
  })

  it("blocks RFC1918 private ranges", async () => {
    await blocked("woocommerce", "http://10.0.0.5/")
    await blocked("woocommerce", "http://172.16.0.1/")
    await blocked("woocommerce", "http://172.31.255.254/")
    await blocked("woocommerce", "http://192.168.1.1/")
  })

  it("blocks CGNAT, benchmarking and TEST-NET ranges", async () => {
    await blocked("woocommerce", "http://100.64.0.1/")
    await blocked("woocommerce", "http://198.18.0.1/")
    await blocked("woocommerce", "http://198.51.100.1/")
    await blocked("woocommerce", "http://203.0.113.1/")
    await blocked("woocommerce", "http://192.0.2.1/")
  })

  it("blocks 0.0.0.0 and multicast", async () => {
    await blocked("woocommerce", "http://0.0.0.0/")
    await blocked("woocommerce", "http://224.0.0.1/")
    await blocked("woocommerce", "http://255.255.255.255/")
  })

  it("blocks IPv6 private, link-local and unique-local addresses", async () => {
    await blocked("woocommerce", "http://[fe80::1]/")
    await blocked("woocommerce", "http://[fd00::1]/")
    await blocked("woocommerce", "http://[fc00::1]/")
    await blocked("woocommerce", "http://[ff02::1]/")
  })

  it("blocks an IPv4-mapped IPv6 loopback", async () => {
    await blocked("woocommerce", "http://[::ffff:127.0.0.1]/")
  })

  it("blocks a public-looking host that resolves to loopback", async () => {
    // localhost resolves to 127.0.0.1 / ::1 on every platform.
    await blocked("woocommerce", "http://localhost:8080/wp-json")
  })

  it("blocks a host that does not resolve at all", async () => {
    const msg = await blocked(
      "woocommerce",
      "http://this-host-does-not-exist-whatsmax-test.invalid/"
    )
    expect(msg).toMatch(/resolved|public host/i)
  })

  it("allows a public IP literal", async () => {
    await allowed("woocommerce", "https://8.8.8.8/wp-json")
    await allowed("woocommerce", "https://1.1.1.1/")
  })
})

describe("ecommerce/url-guard unknown platform", () => {
  it("rejects rather than defaulting to allow", async () => {
    const msg = await validateStoreUrl("magento", "https://8.8.8.8/")
    expect(msg).toBe("Unsupported platform.")
  })
})
