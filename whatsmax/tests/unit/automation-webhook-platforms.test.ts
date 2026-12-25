import crypto from "crypto"
import { describe, it, expect } from "vitest"
import {
  effectivePaths,
  eventAllowed,
  readDeliveryId,
  readEvent,
  resolvePlatform,
  verifySignature,
} from "@/modules/automation/webhook-platforms"
import {
  mergeWebhookConfig,
  publicWebhookConfig,
  readWebhookConfig,
  sanitizeTriggerConfig,
} from "@/modules/automation/webhook-config"

const body = JSON.stringify({ id: 1, email: "a@example.com" })
const secret = "shpss_super_secret"

function base64Hmac(raw: string, key: string): string {
  return crypto.createHmac("sha256", key).update(raw).digest("base64")
}
function hexHmac(raw: string, key: string): string {
  return crypto.createHmac("sha256", key).update(raw).digest("hex")
}
function headers(init: Record<string, string>): Headers {
  return new Headers(init)
}

describe("platform resolution", () => {
  it("falls back to the custom preset for anything unknown", () => {
    expect(resolvePlatform("shopify").id).toBe("shopify")
    expect(resolvePlatform("WooCommerce").id).toBe("woocommerce")
    expect(resolvePlatform("magento").id).toBe("custom")
    expect(resolvePlatform(null).id).toBe("custom")
  })

  it("replaces a preset's paths with the user's mapping for that field only", () => {
    const paths = effectivePaths(resolvePlatform("shopify"), { email: "buyer.mail" })
    expect(paths.email).toEqual(["buyer.mail"])
    expect(paths.phone.length).toBeGreaterThan(1) // untouched preset list
  })
})

describe("verifySignature", () => {
  const shopify = resolvePlatform("shopify")

  it("accepts everything when no secret is configured", () => {
    expect(verifySignature(body, headers({}), { platform: shopify, secret: null, required: false }).ok).toBe(true)
  })

  it("accepts a correct Shopify base64 signature", () => {
    const h = headers({ "x-shopify-hmac-sha256": base64Hmac(body, secret) })
    expect(verifySignature(body, h, { platform: shopify, secret, required: true }).ok).toBe(true)
  })

  it("rejects a signature computed over a different body", () => {
    const h = headers({ "x-shopify-hmac-sha256": base64Hmac("{}", secret) })
    const result = verifySignature(body, h, { platform: shopify, secret, required: true })
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("invalid_signature")
  })

  it("rejects an unsigned request only when a signature is required", () => {
    const required = verifySignature(body, headers({}), { platform: shopify, secret, required: true })
    expect(required).toEqual({ ok: false, reason: "missing_signature" })

    const optional = verifySignature(body, headers({}), { platform: shopify, secret, required: false })
    expect(optional.ok).toBe(true)
  })

  it("accepts hex or base64, with or without the sha256= prefix", () => {
    const custom = resolvePlatform("custom")
    const opts = { platform: custom, secret, header: "x-signature", required: true }
    expect(verifySignature(body, headers({ "x-signature": hexHmac(body, secret) }), opts).ok).toBe(true)
    expect(verifySignature(body, headers({ "x-signature": base64Hmac(body, secret) }), opts).ok).toBe(true)
    expect(
      verifySignature(body, headers({ "x-signature": `sha256=${hexHmac(body, secret)}` }), opts).ok
    ).toBe(true)
    expect(
      verifySignature(body, headers({ "x-signature": hexHmac(body, secret).toUpperCase() }), opts).ok
    ).toBe(true)
  })

  it("does not throw on a garbage signature header", () => {
    const h = headers({ "x-shopify-hmac-sha256": "!!!not-base64!!!" })
    expect(verifySignature(body, h, { platform: shopify, secret, required: true }).ok).toBe(false)
  })
})

describe("event + delivery id", () => {
  it("reads the topic from each platform's header", () => {
    expect(
      readEvent(resolvePlatform("shopify"), headers({ "x-shopify-topic": "orders/create" }), {})
    ).toBe("orders/create")
    expect(
      readEvent(resolvePlatform("woocommerce"), headers({ "x-wc-webhook-topic": "order.updated" }), {})
    ).toBe("order.updated")
  })

  it("falls back to the body for platforms that put the event there", () => {
    expect(readEvent(resolvePlatform("custom"), headers({}), { event: "signup" })).toBe("signup")
    expect(
      readEvent(resolvePlatform("custom"), headers({}), { data: { kind: "signup" } }, null, "data.kind")
    ).toBe("signup")
  })

  it("reads the delivery id used for idempotency", () => {
    expect(readDeliveryId(resolvePlatform("shopify"), headers({ "x-shopify-webhook-id": "abc" }))).toBe("abc")
    expect(readDeliveryId(resolvePlatform("shopify"), headers({}))).toBeNull()
  })
})

describe("eventAllowed", () => {
  it("accepts everything when no filter is set", () => {
    expect(eventAllowed("orders/create", [])).toBe(true)
    expect(eventAllowed(null, [])).toBe(true)
  })

  it("matches exactly, case-insensitively, and by prefix", () => {
    expect(eventAllowed("orders/create", ["orders/create"])).toBe(true)
    expect(eventAllowed("Orders/Create", ["orders/create"])).toBe(true)
    expect(eventAllowed("orders/paid", ["orders/*"])).toBe(true)
    expect(eventAllowed("customers/create", ["orders/*"])).toBe(false)
  })

  it("drops an event-less delivery when a filter is set", () => {
    // Nothing to match against, and the user asked for specific events only.
    expect(eventAllowed(null, ["orders/create"])).toBe(false)
  })
})

describe("webhook config storage", () => {
  it("round-trips a config through trigger_config", () => {
    const merged = mergeWebhookConfig(
      {},
      {
        webhook: {
          platform: "shopify",
          secret,
          require_signature: true,
          events: ["orders/create", " orders/paid "],
          mapping: { email: "customer.email" },
          create_contact: true,
        },
      }
    )
    const config = readWebhookConfig(merged)
    expect(config.platform).toBe("shopify")
    expect(config.secret).toBe(secret)
    expect(config.require_signature).toBe(true)
    expect(config.events).toEqual(["orders/create", "orders/paid"])
    expect(config.mapping.email).toBe("customer.email")
    expect(config.create_contact).toBe(true)
  })

  it("never puts the secret in what the browser receives", () => {
    const stored = mergeWebhookConfig({}, { webhook: { platform: "custom", secret } })
    const publicConfig = publicWebhookConfig(stored)
    expect(publicConfig).not.toHaveProperty("secret")
    expect(publicConfig.has_secret).toBe(true)
    expect(JSON.stringify(sanitizeTriggerConfig(stored))).not.toContain(secret)
  })

  it("keeps the stored secret when the client saves without one", () => {
    const stored = mergeWebhookConfig({}, { webhook: { platform: "custom", secret } })
    // What the builder posts back: the public shape, no secret field.
    const resaved = mergeWebhookConfig(stored, { webhook: publicWebhookConfig(stored) })
    expect(readWebhookConfig(resaved).secret).toBe(secret)
  })

  it("clears the secret only when the client explicitly sends null", () => {
    const stored = mergeWebhookConfig({}, { webhook: { platform: "custom", secret } })
    const cleared = mergeWebhookConfig(stored, { webhook: { platform: "custom", secret: null } })
    expect(readWebhookConfig(cleared).secret).toBeNull()
  })

  it("leaves non-webhook trigger config untouched", () => {
    const merged = mergeWebhookConfig({}, { keywords: ["hi"], webhook: { platform: "custom" } })
    expect(merged.keywords).toEqual(["hi"])
    expect(sanitizeTriggerConfig({ keywords: ["hi"] })).toEqual({ keywords: ["hi"] })
  })

  it("treats an undecryptable secret as absent rather than failing", () => {
    const config = readWebhookConfig({ webhook: { platform: "custom", secret: "not-ciphertext" } })
    expect(config.secret).toBeNull()
  })

  it("defaults everything for an automation that has never been configured", () => {
    const config = readWebhookConfig(null)
    expect(config.platform).toBe("custom")
    expect(config.secret).toBeNull()
    expect(config.events).toEqual([])
    expect(config.create_contact).toBe(false)
  })
})
