import { describe, it, expect } from "vitest"
import {
  applyCredentialAliases,
  canonicalizeCredentialSet,
  hasSecret,
  isNestedCredentials,
  resolveActiveCredentials,
  splitCredentialSets,
} from "@/modules/billing/credentials"
import { GATEWAYS } from "@/components/admin/config/gateways"
import { GATEWAY_KEYS } from "@/modules/billing/registry"

/**
 * PaymentGatewayConfig credentials are Laravel's `{test, live}` shape; the
 * first port wrote a flat map with provider-native key names. Both must
 * resolve, for the mode the row is in, to the keys the gateway classes read.
 */

describe("billing/credentials — test/live mode resolution", () => {
  const nested = {
    test: { publishable_key: "pk_test", secret_key: "sk_test", webhook_secret: "" },
    live: { publishable_key: "pk_live", secret_key: "sk_live", webhook_secret: "whsec_live" },
  }

  it("recognises the nested shape", () => {
    expect(isNestedCredentials(nested)).toBe(true)
    expect(isNestedCredentials({ secret_key: "x" })).toBe(false)
    expect(isNestedCredentials(null)).toBe(false)
    expect(isNestedCredentials([])).toBe(false)
  })

  it("selects the set for the active mode", () => {
    expect(resolveActiveCredentials("stripe", nested, true).secret_key).toBe("sk_test")
    expect(resolveActiveCredentials("stripe", nested, false).secret_key).toBe("sk_live")
    expect(resolveActiveCredentials("stripe", nested, false).webhook_secret).toBe("whsec_live")
  })

  it("keeps a missing side empty rather than borrowing the other mode's secret", () => {
    const onlyTest = { test: { secret_key: "sk_test" } }
    expect(resolveActiveCredentials("stripe", onlyTest, false)).toEqual({})
    expect(hasSecret("stripe", splitCredentialSets(onlyTest, false).live)).toBe(false)
  })

  it("treats a legacy flat row as the credentials of the row's current mode", () => {
    const flat = { secret_key: "sk_flat", webhook_secret: "wh_flat" }
    expect(splitCredentialSets(flat, true)).toEqual({ test: flat, live: {} })
    expect(splitCredentialSets(flat, false)).toEqual({ test: {}, live: flat })
    expect(resolveActiveCredentials("stripe", flat, true).secret_key).toBe("sk_flat")
    expect(resolveActiveCredentials("stripe", flat, false).secret_key).toBe("sk_flat")
  })

  it("ignores nested objects / arrays / nulls inside a set", () => {
    const messy = { test: { secret_key: "a", junk: { x: 1 }, list: [1], nothing: null, n: 5 } }
    expect(splitCredentialSets(messy, true).test).toEqual({ secret_key: "a", n: "5" })
  })
})

describe("billing/credentials — provider-native aliases", () => {
  it("maps the legacy Paymob / MyFatoorah / Xendit keys onto what the gateway classes read", () => {
    const paymob = applyCredentialAliases("paymob", {
      api_key: "pm_key",
      hmac_secret: "pm_hmac",
      integration_id: "12345",
      iframe_id: "77",
    })
    expect(paymob.secret_key).toBe("pm_key")
    expect(paymob.webhook_secret).toBe("pm_hmac")
    expect(paymob.publishable_key).toBe("12345")
    expect(paymob.iframe_id).toBe("77")

    expect(applyCredentialAliases("myfatoorah", { api_key: "mf" }).secret_key).toBe("mf")
    expect(applyCredentialAliases("xendit", { webhook_token: "tok" }).webhook_secret).toBe("tok")
    expect(applyCredentialAliases("paystack", { public_key: "pk" }).publishable_key).toBe("pk")
    expect(applyCredentialAliases("razorpay", { key_id: "id", key_secret: "s" })).toMatchObject({
      publishable_key: "id",
      secret_key: "s",
    })
    expect(applyCredentialAliases("paypal", { client_id: "c", client_secret: "s" })).toMatchObject({
      publishable_key: "c",
      secret_key: "s",
    })
    expect(applyCredentialAliases("iyzico", { merchant_id: "m" }).webhook_secret).toBe("m")
  })

  it("is bidirectional so canonical rows also expose the native spelling", () => {
    const c = applyCredentialAliases("paymob", { secret_key: "k", publishable_key: "9" })
    expect(c.api_key).toBe("k")
    expect(c.integration_id).toBe("9")
  })

  it("never overwrites a non-empty value with an alias", () => {
    const c = applyCredentialAliases("mollie", { secret_key: "live_x", api_key: "test_y" })
    expect(c.secret_key).toBe("live_x")
    expect(c.api_key).toBe("test_y")
  })

  it("canonicalizes a legacy set for storage, preferring the canonical spelling", () => {
    expect(canonicalizeCredentialSet("paymob", { api_key: "a", hmac_secret: "h" })).toEqual({
      secret_key: "a",
      webhook_secret: "h",
    })
    expect(canonicalizeCredentialSet("paymob", { api_key: "old", secret_key: "new" })).toEqual({
      secret_key: "new",
    })
    expect(canonicalizeCredentialSet("stripe", { secret_key: "", api_key: "" })).toEqual({
      secret_key: "",
      api_key: "",
    })
  })

  it("hasSecret = PaymentGatewayConfig::hasActiveCredentials (secret_key non-empty)", () => {
    expect(hasSecret("stripe", { secret_key: "sk" })).toBe(true)
    expect(hasSecret("stripe", { publishable_key: "pk" })).toBe(false)
    expect(hasSecret("paddle", { api_key: "pdl" })).toBe(true)
    expect(hasSecret("paypal", { client_secret: "cs" })).toBe(true)
    expect(hasSecret("paymob", { api_key: "x" })).toBe(true)
    expect(hasSecret("tap", {})).toBe(false)
  })
})

describe("billing/credentials — admin field catalogue matches the gateway classes", () => {
  it("every gateway form has a secret_key field (the enable guard's requirement)", () => {
    for (const g of GATEWAYS) {
      expect(
        g.fields.some((f) => f.key === "secret_key"),
        `${g.gateway} form has no secret_key field`
      ).toBe(true)
    }
  })

  it("only uses Laravel's canonical keys plus Paymob's iframe_id", () => {
    const allowed = new Set(["publishable_key", "secret_key", "webhook_secret", "iframe_id"])
    for (const g of GATEWAYS) {
      for (const f of g.fields) expect(allowed.has(f.key), `${g.gateway}.${f.key}`).toBe(true)
    }
  })

  it("has a hint and a note for every gateway", () => {
    for (const g of GATEWAYS) {
      expect(g.note, g.gateway).toBeTruthy()
      for (const f of g.fields) expect(f.hint, `${g.gateway}.${f.key}`).toBeTruthy()
    }
  })

  it("defines an alias table entry for every registered gateway", () => {
    for (const key of GATEWAY_KEYS) {
      expect(applyCredentialAliases(key, {})).toEqual({})
    }
  })
})
