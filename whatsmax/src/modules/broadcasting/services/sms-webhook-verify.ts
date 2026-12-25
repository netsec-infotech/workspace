/**
 * SMS delivery-report webhook authentication — port of the verify* methods in
 * SmsStatusWebhookController.
 *
 * Same contract as Laravel: every check is a no-op until the matching secret is
 * configured; once it is, a bad/missing signature is a 401. Laravel reads the
 * secrets from config/services.php (env); we read the same env names:
 *
 *   TWILIO_AUTH_TOKEN                      → X-Twilio-Signature (HMAC-SHA1)
 *   NEXMO_API_SECRET | VONAGE_API_SECRET   → `sig` param (MD5 of sorted params)
 *   MESSAGEBIRD_SIGNING_KEY                → MessageBird-Signature (HMAC-SHA256)
 *   SMSBD_WEBHOOK_SECRET                   → token / X-Smsbd-Token
 *   REVE_WEBHOOK_SECRET                    → X-Reve-Token / token
 *   <PROVIDER>_WEBHOOK_SECRET              → token / X-Webhook-Token
 *     (plivo, telnyx, infobip, clicksend, bulksmsbd, mimsms, fast2sms)
 *   SMS_WEBHOOK_SECRET                     → optional shared token for ALL
 *     providers (port extra; lets an operator lock down gateways that cannot
 *     sign, e.g. sms.net.bd, by appending ?token=… to the DLR URL)
 *
 * Pure functions — no DB, no env reads except in secretsFromEnv().
 */

import { createHash, createHmac, timingSafeEqual } from "crypto"

export interface SmsWebhookRequest {
  provider: string
  /** Candidate absolute URLs the provider may have signed (public + as-seen). */
  urls: string[]
  /** Raw query string without the leading "?". */
  queryString: string
  /** Raw request body exactly as received. */
  rawBody: string
  /** Body params only (form / JSON top level), stringified. */
  bodyParams: Record<string, string>
  /** Query + body params merged (Laravel's $request->all()). */
  allParams: Record<string, string>
  /** Lower-cased header map. */
  headers: Record<string, string>
  production: boolean
}

export interface SmsWebhookSecrets {
  twilioAuthToken?: string
  nexmoApiSecret?: string
  messagebirdSigningKey?: string
  smsbdSecret?: string
  reveSecret?: string
  /** Generic per-provider `<provider>.webhook_secret`. */
  generic?: Record<string, string | undefined>
  /** Shared token applied to every provider when set. */
  shared?: string
}

export type VerifyResult = { ok: true } | { ok: false; reason: string }

const OK: VerifyResult = { ok: true }
const deny = (reason: string): VerifyResult => ({ ok: false, reason })

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

const GENERIC_TOKEN_PROVIDERS = [
  "plivo",
  "telnyx",
  "infobip",
  "clicksend",
  "bulksmsbd",
  "mimsms",
  "fast2sms",
]

export function secretsFromEnv(env: NodeJS.ProcessEnv = process.env): SmsWebhookSecrets {
  const generic: Record<string, string | undefined> = {}
  for (const p of GENERIC_TOKEN_PROVIDERS) {
    generic[p] = env[`${p.toUpperCase()}_WEBHOOK_SECRET`] || undefined
  }
  return {
    twilioAuthToken: env.TWILIO_AUTH_TOKEN || undefined,
    nexmoApiSecret: env.NEXMO_API_SECRET || env.VONAGE_API_SECRET || undefined,
    messagebirdSigningKey: env.MESSAGEBIRD_SIGNING_KEY || undefined,
    smsbdSecret: env.SMSBD_WEBHOOK_SECRET || undefined,
    reveSecret: env.REVE_WEBHOOK_SECRET || undefined,
    generic,
    shared: env.SMS_WEBHOOK_SECRET || undefined,
  }
}

// ── Twilio ──────────────────────────────────────────────────────────────────

/** base64(HMAC-SHA1(url + sorted(k+v)…, authToken)) — Twilio request validation. */
export function twilioSignature(
  url: string,
  params: Record<string, string>,
  authToken: string
): string {
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((k) => k + params[k])
      .join("")
  return createHmac("sha1", authToken).update(data).digest("base64")
}

function verifyTwilio(req: SmsWebhookRequest, authToken: string): VerifyResult {
  const received = req.headers["x-twilio-signature"] ?? ""
  if (!received) return deny("Invalid Twilio signature")
  // Twilio signs the POST body params; Laravel's port signs $request->all().
  // Accept either, against every URL the request may have been addressed to
  // (the public APP_URL form and the one this process saw behind a proxy).
  for (const url of req.urls) {
    for (const params of [req.bodyParams, req.allParams]) {
      if (safeEqual(twilioSignature(url, params, authToken), received)) return OK
    }
  }
  return deny("Invalid Twilio signature")
}

// ── Vonage / Nexmo ──────────────────────────────────────────────────────────

/** md5("&k=v&k=v…" + secret) over the ksorted params without `sig`. */
export function nexmoSignature(params: Record<string, string>, secret: string): string {
  const message =
    "&" +
    Object.keys(params)
      .filter((k) => k !== "sig")
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&")
  return createHash("md5")
    .update(message + secret)
    .digest("hex")
}

function verifyNexmo(req: SmsWebhookRequest, secret: string): VerifyResult {
  const sig = req.allParams.sig ?? ""
  if (!sig) {
    // No signature present — allowed outside production (mirrors Laravel).
    return req.production ? deny("Missing Vonage signature") : OK
  }
  return safeEqual(nexmoSignature(req.allParams, secret), sig.toLowerCase())
    ? OK
    : deny("Invalid Vonage signature")
}

// ── MessageBird ─────────────────────────────────────────────────────────────

/**
 * base64(HMAC-SHA256("ts\nquery\nsha256(body)", key)). Laravel hashes the body
 * to a hex string; MessageBird's own spec uses the raw digest bytes — both
 * encodings are produced so either a Laravel-compatible sender or the real
 * gateway validates.
 */
export function messageBirdSignatures(
  timestamp: string,
  queryString: string,
  rawBody: string,
  key: string
): string[] {
  const hex = createHash("sha256").update(rawBody).digest("hex")
  const laravel = createHmac("sha256", key)
    .update(`${timestamp}\n${queryString}\n${hex}`)
    .digest("base64")

  const bin = createHash("sha256").update(rawBody).digest()
  const spec = createHmac("sha256", key)
    .update(Buffer.concat([Buffer.from(`${timestamp}\n${queryString}\n`), bin]))
    .digest("base64")
  return [laravel, spec]
}

function verifyMessageBird(req: SmsWebhookRequest, key: string): VerifyResult {
  const signature = req.headers["messagebird-signature"] ?? ""
  if (!signature) {
    return req.production ? deny("Missing MessageBird signature") : OK
  }
  const ts = req.headers["messagebird-request-timestamp"] ?? ""
  const candidates = messageBirdSignatures(ts, req.queryString, req.rawBody, key)
  return candidates.some((c) => safeEqual(c, signature))
    ? OK
    : deny("Invalid MessageBird signature")
}

// ── Token-based gateways ────────────────────────────────────────────────────

function verifyToken(
  req: SmsWebhookRequest,
  secret: string,
  headerName: string,
  headerFirst: boolean,
  reason: string
): VerifyResult {
  const fromParam = req.allParams.token ?? ""
  const fromHeader = req.headers[headerName] ?? ""
  const token = headerFirst ? fromHeader || fromParam : fromParam || fromHeader
  return token && safeEqual(secret, token) ? OK : deny(reason)
}

/** Dispatch — mirrors the `match ($provider)` at the top of handle(). */
export function verifySmsWebhook(
  req: SmsWebhookRequest,
  secrets: SmsWebhookSecrets
): VerifyResult {
  if (secrets.shared) {
    const shared = verifyToken(req, secrets.shared, "x-webhook-token", false, "Invalid webhook token")
    if (!shared.ok) return shared
  }

  switch (req.provider) {
    case "twilio":
      return secrets.twilioAuthToken ? verifyTwilio(req, secrets.twilioAuthToken) : OK
    case "nexmo":
      return secrets.nexmoApiSecret ? verifyNexmo(req, secrets.nexmoApiSecret) : OK
    case "messagebird":
      return secrets.messagebirdSigningKey
        ? verifyMessageBird(req, secrets.messagebirdSigningKey)
        : OK
    case "smsbd":
      return secrets.smsbdSecret
        ? verifyToken(req, secrets.smsbdSecret, "x-smsbd-token", false, "Invalid SMSBD webhook token")
        : OK
    case "reve":
      return secrets.reveSecret
        ? verifyToken(req, secrets.reveSecret, "x-reve-token", true, "Invalid REVE webhook token")
        : OK
    case "sms_dot_bd":
      return OK // sms.net.bd does not sign DLR callbacks
    default: {
      const secret = secrets.generic?.[req.provider]
      return secret
        ? verifyToken(req, secret, "x-webhook-token", false, "Invalid webhook token")
        : OK
    }
  }
}
