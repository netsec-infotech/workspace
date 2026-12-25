import crypto from "crypto"

/**
 * Pure webhook-signature helpers shared by the gateway classes. No I/O — every
 * function takes the secret explicitly so the exact Laravel algorithms can be
 * unit-tested (tests/unit/billing-signatures.test.ts).
 *
 * Rule for every gateway (G20): when a secret is configured the signature is
 * ALWAYS enforced — a missing header is a failure, never a skip.
 */

/** Constant-time string compare (hash_equals). Length mismatch → false. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(String(a))
  const bb = Buffer.from(String(b))
  if (ab.length !== bb.length) return false
  try {
    return crypto.timingSafeEqual(ab, bb)
  } catch {
    return false
  }
}

export function hmacHex(algo: "sha256" | "sha512", secret: string, payload: string): string {
  return crypto.createHmac(algo, secret).update(payload).digest("hex")
}

export function hmacBase64(algo: "sha256" | "sha512", secret: string, payload: string): string {
  return crypto.createHmac(algo, secret).update(payload).digest("base64")
}

/**
 * Hex HMAC over the raw body — Razorpay (`X-Razorpay-Signature`, sha256) and
 * Paystack (`x-paystack-signature`, sha512). Empty secret or signature → false.
 */
export function verifyHmacHex(
  payload: string,
  signature: string | null | undefined,
  secret: string,
  algo: "sha256" | "sha512" = "sha256"
): boolean {
  if (!secret || !signature) return false
  return safeEqual(hmacHex(algo, secret, payload), signature.trim().toLowerCase())
}

/** Stripe's default replay tolerance (Webhook::DEFAULT_TOLERANCE). */
export const STRIPE_TOLERANCE_SEC = 300

/**
 * Stripe-Signature: `t=<unix>,v1=<hex>[,v1=<hex>…]`, HMAC-SHA256 over
 * `${t}.${payload}`. Mirrors \Stripe\Webhook::constructEvent, including the
 * timestamp tolerance that stops a captured request from being replayed later
 * and the multiple-v1 form Stripe sends while a secret is being rolled.
 */
export function verifyStripeSignature(
  payload: string,
  header: string | null | undefined,
  secret: string,
  toleranceSec: number = STRIPE_TOLERANCE_SEC,
  nowMs: number = Date.now()
): boolean {
  if (!header || !secret) return false
  let timestamp = ""
  const signatures: string[] = []
  for (const part of header.split(",")) {
    const idx = part.indexOf("=")
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k === "t") timestamp = v
    else if (k === "v1") signatures.push(v)
  }
  if (!/^\d+$/.test(timestamp) || signatures.length === 0) return false

  const expected = hmacHex("sha256", secret, `${timestamp}.${payload}`)
  if (!signatures.some((sig) => safeEqual(expected, sig))) return false

  if (toleranceSec > 0) {
    const age = Math.abs(Math.floor(nowMs / 1000) - Number(timestamp))
    if (age > toleranceSec) return false
  }
  return true
}

/** Paddle-Signature: `ts=<unix>;h1=<hex>`, HMAC-SHA256 over `${ts}:${payload}`. */
export function verifyPaddleSignature(
  payload: string,
  header: string | null | undefined,
  secret: string
): boolean {
  if (!header || !secret) return false
  let ts = ""
  let h1 = ""
  for (const part of header.split(";")) {
    const idx = part.indexOf("=")
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k === "ts") ts = v
    else if (k === "h1") h1 = v
  }
  if (!ts || !h1) return false
  return safeEqual(hmacHex("sha256", secret, `${ts}:${payload}`), h1)
}

/**
 * Cashfree: base64(HMAC-SHA256(timestamp + rawBody, clientSecret)) in
 * `x-webhook-signature`, timestamp in `x-webhook-timestamp`.
 */
export function verifyCashfreeSignature(
  payload: string,
  timestamp: string | null | undefined,
  signature: string | null | undefined,
  secret: string
): boolean {
  if (!secret || !signature) return false
  return safeEqual(hmacBase64("sha256", secret, `${timestamp ?? ""}${payload}`), signature)
}

/** Shared-token headers (Xendit `x-callback-token`). Empty token/secret → false. */
export function verifyToken(token: string | null | undefined, secret: string): boolean {
  if (!secret || !token) return false
  return safeEqual(secret, token)
}

// ── Tap ──────────────────────────────────────────────────────────────────────

/** Tap quotes these in 3-decimal major units (TapGateway::THREE_DECIMAL_CURRENCIES). */
export const TAP_THREE_DECIMAL_CURRENCIES = ["KWD", "BHD", "OMR", "JOD", "TND", "LYD"]

export interface TapChargeLike {
  id?: string
  status?: string
  amount?: number | string
  currency?: string
  reference?: { gateway?: string; payment?: string }
  transaction?: { created?: string | number }
}

/** The exact string Tap signs for a charge (TapGateway::verifySignature). */
export function tapHashString(charge: TapChargeLike): string {
  const currency = String(charge.currency ?? "").toUpperCase()
  const decimals = TAP_THREE_DECIMAL_CURRENCIES.includes(currency) ? 3 : 2
  const amount = Number(charge.amount ?? 0).toFixed(decimals)
  return (
    `x_id${charge.id ?? ""}` +
    `x_amount${amount}` +
    `x_currency${currency}` +
    `x_gateway_reference${charge.reference?.gateway ?? ""}` +
    `x_payment_reference${charge.reference?.payment ?? ""}` +
    `x_status${charge.status ?? ""}` +
    `x_created${charge.transaction?.created ?? ""}`
  )
}

/** `hashstring` header is mandatory in every environment — no header, no entry. */
export function verifyTapSignature(
  charge: TapChargeLike,
  hashstring: string | null | undefined,
  secret: string
): boolean {
  if (!secret || !hashstring || !charge.id) return false
  return safeEqual(hmacHex("sha256", secret, tapHashString(charge)), hashstring)
}
