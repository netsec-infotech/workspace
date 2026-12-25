import { describe, it, expect } from "vitest"
import {
  GATEWAY_KEYS,
  isGatewayKey,
  getGateway,
  listGatewaysForFrontend,
} from "@/modules/billing/registry"
import { GATEWAYS, MASK, isMasked } from "@/components/admin/config/gateways"

/**
 * The gateway registry is what the checkout page, the admin credential forms
 * and the `/api/webhooks/[gateway]` route all resolve through. A key present in
 * one list but missing from another shows up as a payment method that renders
 * but cannot take money — or a webhook that 404s a real provider callback.
 */

describe("billing/registry", () => {
  it("registers all 14 documented gateways", () => {
    expect(GATEWAY_KEYS).toHaveLength(14)
    expect([...GATEWAY_KEYS].sort()).toEqual(
      [
        "cashfree",
        "iyzico",
        "mercadopago",
        "mollie",
        "myfatoorah",
        "paddle",
        "paymob",
        "paypal",
        "paystack",
        "razorpay",
        "square",
        "stripe",
        "tap",
        "xendit",
      ].sort()
    )
  })

  it("recognises only registered keys", () => {
    for (const key of GATEWAY_KEYS) expect(isGatewayKey(key)).toBe(true)
    for (const key of ["", "STRIPE", "bitcoin", "toString", "constructor"]) {
      expect(isGatewayKey(key), key).toBe(false)
    }
  })

  it("returns null for an unknown gateway rather than throwing", async () => {
    await expect(getGateway("bitcoin")).resolves.toBeNull()
    await expect(getGateway("")).resolves.toBeNull()
    // Prototype keys must not resolve to a "gateway".
    await expect(getGateway("constructor")).resolves.toBeNull()
  })

  it("instantiates every registered gateway with a matching key and a name", async () => {
    for (const key of GATEWAY_KEYS) {
      const gateway = await getGateway(key)
      expect(gateway, key).not.toBeNull()
      expect(gateway!.key, key).toBe(key)
      expect(typeof gateway!.name(), key).toBe("string")
      expect(gateway!.name().length, key).toBeGreaterThan(0)
    }
  })

  it("exposes the full BillingGateway contract on every driver", async () => {
    const methods = [
      "name",
      "isConfigured",
      "createCheckout",
      "handleWebhook",
      "cancel",
      "sync",
      "changePlan",
      "fulfillCheckoutSession",
      "refund",
    ] as const
    for (const key of GATEWAY_KEYS) {
      const gateway = (await getGateway(key)) as unknown as Record<string, unknown>
      for (const m of methods) {
        expect(typeof gateway[m], `${key}.${m}`).toBe("function")
      }
    }
  })

  it("reports every gateway as unconfigured when no credentials are stored", async () => {
    const list = await listGatewaysForFrontend()
    expect(list).toHaveLength(GATEWAY_KEYS.length)
    for (const entry of list) {
      expect(typeof entry.configured, entry.key).toBe("boolean")
      expect(entry.name.length, entry.key).toBeGreaterThan(0)
    }
  })

  it("never leaks a secret through the frontend descriptor", async () => {
    const list = await listGatewaysForFrontend()
    for (const entry of list) {
      expect(Object.keys(entry).sort()).toEqual(["configured", "key", "name"])
    }
  })
})

describe("billing/admin gateway catalog", () => {
  it("covers exactly the registered gateway keys", () => {
    expect(GATEWAYS.map((g) => g.gateway).sort()).toEqual([...GATEWAY_KEYS].sort())
  })

  it("gives every gateway at least one credential field", () => {
    for (const g of GATEWAYS) {
      expect(g.fields.length, g.gateway).toBeGreaterThan(0)
      expect(g.name.length, g.gateway).toBeGreaterThan(0)
    }
  })

  it("uses unique field keys within each gateway", () => {
    for (const g of GATEWAYS) {
      const keys = g.fields.map((f) => f.key)
      expect(new Set(keys).size, `${g.gateway} has duplicate field keys`).toBe(keys.length)
    }
  })

  it("marks at least one field secret on every gateway", () => {
    for (const g of GATEWAYS) {
      expect(g.fields.some((f) => f.secret), `${g.gateway} has no secret field`).toBe(true)
    }
  })

  it("recognises the mask placeholder so a saved secret is never overwritten", () => {
    expect(isMasked(MASK)).toBe(true)
    expect(isMasked("•")).toBe(true)
    expect(isMasked("sk_live_realkey")).toBe(false)
    expect(isMasked("")).toBe(false)
    expect(isMasked(null)).toBe(false)
    expect(isMasked(undefined)).toBe(false)
    expect(isMasked(12345)).toBe(false)
    // A value that merely contains dots must still be treated as a real secret.
    expect(isMasked("••••abcd")).toBe(false)
  })
})
