import { describe, it, expect } from "vitest"
import crypto from "crypto"
import {
  hmacBase64,
  hmacHex,
  safeEqual,
  STRIPE_TOLERANCE_SEC,
  tapHashString,
  verifyCashfreeSignature,
  verifyHmacHex,
  verifyPaddleSignature,
  verifyStripeSignature,
  verifyTapSignature,
  verifyToken,
} from "@/modules/billing/signatures"
import {
  PAYMOB_TRANSACTION_HMAC_FIELDS,
  paymobHmacString,
  verifyPaymobHmac,
} from "@/modules/billing/gateways/paymob"

const SECRET = "whsec_test_secret"

describe("billing/signatures — primitives", () => {
  it("safeEqual is a constant-time equality that rejects length mismatches", () => {
    expect(safeEqual("abc", "abc")).toBe(true)
    expect(safeEqual("abc", "abd")).toBe(false)
    expect(safeEqual("abc", "abcd")).toBe(false)
    expect(safeEqual("", "")).toBe(true)
  })

  it("hmacHex / hmacBase64 match node crypto", () => {
    expect(hmacHex("sha256", "k", "p")).toBe(crypto.createHmac("sha256", "k").update("p").digest("hex"))
    expect(hmacBase64("sha512", "k", "p")).toBe(
      crypto.createHmac("sha512", "k").update("p").digest("base64")
    )
  })

  it("verifyHmacHex (Razorpay sha256 / Paystack sha512) requires both a secret and a header", () => {
    const body = '{"event":"charge.success"}'
    const sig512 = hmacHex("sha512", SECRET, body)
    expect(verifyHmacHex(body, sig512, SECRET, "sha512")).toBe(true)
    expect(verifyHmacHex(body, sig512.toUpperCase(), SECRET, "sha512")).toBe(true)
    expect(verifyHmacHex(body, sig512, "other", "sha512")).toBe(false)
    expect(verifyHmacHex(body, null, SECRET, "sha512")).toBe(false)
    expect(verifyHmacHex(body, "", SECRET, "sha512")).toBe(false)
    expect(verifyHmacHex(body, sig512, "", "sha512")).toBe(false)
    const sig256 = hmacHex("sha256", SECRET, body)
    expect(verifyHmacHex(body, sig256, SECRET)).toBe(true)
    expect(verifyHmacHex(body + " ", sig256, SECRET)).toBe(false)
  })

  it("verifyToken (Xendit x-callback-token) never accepts an empty token", () => {
    expect(verifyToken("tok", "tok")).toBe(true)
    expect(verifyToken("nope", "tok")).toBe(false)
    expect(verifyToken("", "tok")).toBe(false)
    expect(verifyToken(null, "tok")).toBe(false)
    expect(verifyToken("", "")).toBe(false)
  })
})

describe("billing/signatures — Stripe", () => {
  const payload = '{"id":"evt_1","type":"invoice.paid"}'
  const now = 1_800_000_000_000
  const sign = (t: number) => hmacHex("sha256", SECRET, `${t}.${payload}`)

  it("accepts a fresh, correctly signed header", () => {
    const t = Math.floor(now / 1000)
    expect(verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, SECRET, STRIPE_TOLERANCE_SEC, now)).toBe(true)
  })

  it("accepts any of several v1 signatures (secret rolling)", () => {
    const t = Math.floor(now / 1000)
    const header = `t=${t},v1=deadbeef,v1=${sign(t)},v0=ignored`
    expect(verifyStripeSignature(payload, header, SECRET, 300, now)).toBe(true)
  })

  it("rejects a replayed request outside the 300s tolerance (G19)", () => {
    const old = Math.floor(now / 1000) - 301
    expect(verifyStripeSignature(payload, `t=${old},v1=${sign(old)}`, SECRET, 300, now)).toBe(false)
    const edge = Math.floor(now / 1000) - 300
    expect(verifyStripeSignature(payload, `t=${edge},v1=${sign(edge)}`, SECRET, 300, now)).toBe(true)
    // tolerance 0 disables the check
    expect(verifyStripeSignature(payload, `t=${old},v1=${sign(old)}`, SECRET, 0, now)).toBe(true)
  })

  it("rejects tampering, wrong secret, missing parts and missing header", () => {
    const t = Math.floor(now / 1000)
    expect(verifyStripeSignature(payload + "x", `t=${t},v1=${sign(t)}`, SECRET, 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, "bad", 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, `v1=${sign(t)}`, SECRET, 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, `t=${t}`, SECRET, 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, `t=abc,v1=${sign(t)}`, SECRET, 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, null, SECRET, 300, now)).toBe(false)
    expect(verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, "", 300, now)).toBe(false)
  })
})

describe("billing/signatures — Paddle", () => {
  const payload = '{"event_type":"transaction.completed"}'
  it("verifies ts;h1 over `${ts}:${payload}`", () => {
    const h1 = hmacHex("sha256", SECRET, `1700000000:${payload}`)
    expect(verifyPaddleSignature(payload, `ts=1700000000;h1=${h1}`, SECRET)).toBe(true)
    expect(verifyPaddleSignature(payload, `ts=1700000001;h1=${h1}`, SECRET)).toBe(false)
    expect(verifyPaddleSignature(payload, `h1=${h1}`, SECRET)).toBe(false)
    expect(verifyPaddleSignature(payload, "ts=1700000000", SECRET)).toBe(false)
    expect(verifyPaddleSignature(payload, null, SECRET)).toBe(false)
    expect(verifyPaddleSignature(payload, `ts=1700000000;h1=${h1}`, "")).toBe(false)
  })
})

describe("billing/signatures — Cashfree", () => {
  const payload = '{"type":"SUBSCRIPTION_PAYMENT_SUCCESS"}'
  it("verifies base64(HMAC-SHA256(timestamp + body))", () => {
    const sig = hmacBase64("sha256", SECRET, `1700000000${payload}`)
    expect(verifyCashfreeSignature(payload, "1700000000", sig, SECRET)).toBe(true)
    expect(verifyCashfreeSignature(payload, "1700000001", sig, SECRET)).toBe(false)
    expect(verifyCashfreeSignature(payload, "1700000000", "", SECRET)).toBe(false)
    expect(verifyCashfreeSignature(payload, "1700000000", null, SECRET)).toBe(false)
    expect(verifyCashfreeSignature(payload, "1700000000", sig, "")).toBe(false)
  })
})

describe("billing/signatures — Tap hashstring (G7)", () => {
  const charge = {
    id: "chg_TS02A5220231523Qa6H0906271",
    status: "CAPTURED",
    amount: 10.5,
    currency: "KWD",
    reference: { gateway: "gw_ref_1", payment: "pay_ref_9" },
    transaction: { created: "1700000000000" },
  }

  it("builds Laravel's exact field order with currency-aware amount precision", () => {
    expect(tapHashString(charge)).toBe(
      "x_idchg_TS02A5220231523Qa6H0906271x_amount10.500x_currencyKWD" +
        "x_gateway_referencegw_ref_1x_payment_referencepay_ref_9x_statusCAPTUREDx_created1700000000000"
    )
    expect(tapHashString({ ...charge, currency: "USD", amount: 19.9 })).toContain("x_amount19.90x_currencyUSD")
    expect(tapHashString({ id: "c", status: "INITIATED", amount: 1, currency: "sar" })).toBe(
      "x_idcx_amount1.00x_currencySARx_gateway_referencex_payment_referencex_statusINITIATEDx_created"
    )
  })

  it("accepts the HMAC-SHA256 of that string keyed by the secret API key", () => {
    const hash = hmacHex("sha256", SECRET, tapHashString(charge))
    expect(verifyTapSignature(charge, hash, SECRET)).toBe(true)
    expect(verifyTapSignature({ ...charge, amount: 10.501 }, hash, SECRET)).toBe(false)
    expect(verifyTapSignature({ ...charge, status: "INITIATED" }, hash, SECRET)).toBe(false)
  })

  it("is mandatory: no hashstring, no charge id or no secret is a rejection", () => {
    const hash = hmacHex("sha256", SECRET, tapHashString(charge))
    expect(verifyTapSignature(charge, "", SECRET)).toBe(false)
    expect(verifyTapSignature(charge, null, SECRET)).toBe(false)
    expect(verifyTapSignature({ ...charge, id: "" }, hash, SECRET)).toBe(false)
    expect(verifyTapSignature(charge, hash, "")).toBe(false)
  })
})

describe("billing/signatures — Paymob HMAC (SHA-512 over the ordered field list)", () => {
  const tx = {
    amount_cents: 100,
    created_at: "2026-09-18T10:00:00",
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    id: 555,
    integration_id: 12,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 7 },
    owner: 3,
    pending: false,
    source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
    success: true,
  }

  it("concatenates the 20 documented fields in order, booleans as true/false", () => {
    expect(PAYMOB_TRANSACTION_HMAC_FIELDS).toHaveLength(20)
    expect(paymobHmacString(tx)).toBe(
      "1002026-09-18T10:00:00EGPfalsefalse55512truefalsefalsefalsetruefalse73false2346MasterCardcardtrue"
    )
    expect(paymobHmacString({ amount_cents: 100, success: true, order: { id: 7 } })).toBe("1007true")
  })

  it("verifies case-insensitively and rejects tampering / empty inputs", () => {
    const hmac = hmacHex("sha512", "secret", paymobHmacString(tx))
    expect(verifyPaymobHmac(tx, hmac, "secret")).toBe(true)
    expect(verifyPaymobHmac(tx, hmac.toUpperCase(), "secret")).toBe(true)
    expect(verifyPaymobHmac({ ...tx, amount_cents: 101 }, hmac, "secret")).toBe(false)
    expect(verifyPaymobHmac(tx, "", "secret")).toBe(false)
    expect(verifyPaymobHmac(tx, hmac, "")).toBe(false)
  })
})
