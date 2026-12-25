/**
 * Webhook automation platform presets.
 *
 * An automation with the `webhook` trigger exposes one public URL
 * (/api/webhooks/automation/{token}). A preset teaches that endpoint how the
 * sending platform speaks: where it puts its signature, how that signature is
 * computed, which header carries the topic and the delivery id, and where the
 * customer's email / phone / name live inside the body.
 *
 * `custom` is the escape hatch that makes "any webhook platform" true: no
 * signature unless the user asks for one, header names configurable, field
 * paths free-form.
 *
 * Pure module — no Prisma, no env — so the route, the builder and the unit
 * tests all share exactly the same rules.
 */

import crypto from "crypto"

export type SignatureEncoding = "base64" | "hex"

export interface IdentityPaths {
  /** Dotted payload paths, tried in order; first non-empty wins. */
  email: string[]
  phone: string[]
  first_name: string[]
  last_name: string[]
}

export interface WebhookPlatform {
  id: string
  label: string
  /** Header carrying the HMAC-SHA256 signature of the raw body. */
  signatureHeader: string | null
  signatureEncoding: SignatureEncoding
  /** Header carrying the topic / event name. */
  eventHeader: string | null
  /** Payload path to the event name, when the platform sends it in the body. */
  eventPath: string | null
  /** Headers carrying a delivery id, tried in order (idempotency). */
  deliveryIdHeaders: string[]
  /** Where this platform puts the customer's identifiers. */
  paths: IdentityPaths
  /** Sample topics, offered in the builder's event-filter field. */
  sampleEvents: string[]
}

const NO_PATHS: IdentityPaths = { email: [], phone: [], first_name: [], last_name: [] }

export const WEBHOOK_PLATFORMS: Record<string, WebhookPlatform> = {
  shopify: {
    id: "shopify",
    label: "Shopify",
    // Shopify signs the raw body with the app's API secret, base64.
    signatureHeader: "x-shopify-hmac-sha256",
    signatureEncoding: "base64",
    eventHeader: "x-shopify-topic",
    eventPath: null,
    deliveryIdHeaders: ["x-shopify-webhook-id", "x-shopify-event-id"],
    paths: {
      // Order payloads carry `email` at the root; customer/checkout payloads don't.
      email: ["email", "customer.email", "contact_email", "billing_address.email"],
      phone: ["phone", "customer.phone", "billing_address.phone", "shipping_address.phone"],
      first_name: ["customer.first_name", "billing_address.first_name", "first_name"],
      last_name: ["customer.last_name", "billing_address.last_name", "last_name"],
    },
    sampleEvents: ["orders/create", "orders/paid", "orders/fulfilled", "customers/create", "checkouts/create"],
  },
  woocommerce: {
    id: "woocommerce",
    label: "WooCommerce",
    // Woo signs the raw body with the webhook's own secret, base64.
    signatureHeader: "x-wc-webhook-signature",
    signatureEncoding: "base64",
    eventHeader: "x-wc-webhook-topic",
    eventPath: null,
    deliveryIdHeaders: ["x-wc-webhook-delivery-id", "x-wc-webhook-id"],
    paths: {
      email: ["billing.email", "email", "customer.email"],
      phone: ["billing.phone", "shipping.phone", "phone"],
      first_name: ["billing.first_name", "first_name"],
      last_name: ["billing.last_name", "last_name"],
    },
    sampleEvents: ["order.created", "order.updated", "customer.created", "product.created"],
  },
  custom: {
    id: "custom",
    label: "Custom / any platform",
    // Off unless the user turns signing on and names a header.
    signatureHeader: null,
    signatureEncoding: "hex",
    eventHeader: null,
    eventPath: "event",
    deliveryIdHeaders: ["x-delivery-id", "x-request-id", "x-idempotency-key"],
    paths: {
      email: ["email", "customer.email", "contact.email", "data.email"],
      phone: ["phone", "customer.phone", "contact.phone", "data.phone"],
      first_name: ["first_name", "firstName", "customer.first_name", "contact.first_name"],
      last_name: ["last_name", "lastName", "customer.last_name", "contact.last_name"],
    },
    sampleEvents: [],
  },
}

export const DEFAULT_PLATFORM = "custom"

export function resolvePlatform(id: string | null | undefined): WebhookPlatform {
  const key = String(id ?? "").trim().toLowerCase()
  return WEBHOOK_PLATFORMS[key] ?? WEBHOOK_PLATFORMS[DEFAULT_PLATFORM]
}

/** Identity paths for a platform, with any user mapping taking precedence. */
export function effectivePaths(
  platform: WebhookPlatform,
  mapping?: Partial<Record<keyof IdentityPaths, string | null | undefined>>
): IdentityPaths {
  const merge = (key: keyof IdentityPaths): string[] => {
    const custom = String(mapping?.[key] ?? "").trim()
    // A mapped path is authoritative: if the user says the email is at
    // `data.buyer.mail`, a stray root-level `email` must not win instead.
    if (custom !== "") return [custom]
    return platform.paths[key] ?? NO_PATHS[key]
  }
  return {
    email: merge("email"),
    phone: merge("phone"),
    first_name: merge("first_name"),
    last_name: merge("last_name"),
  }
}

// ─── Signatures ─────────────────────────────────────────────────────────────

function digest(rawBody: string, secret: string, encoding: SignatureEncoding): string {
  return crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest(encoding)
}

/** Constant-time compare that never throws on length mismatch. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  if (x.length !== y.length || x.length === 0) return false
  return crypto.timingSafeEqual(x, y)
}

export interface SignatureCheck {
  /** Did the request pass? */
  ok: boolean
  /** Why it failed, for the delivery log. */
  reason?: "missing_signature" | "invalid_signature"
}

export interface SignatureOptions {
  platform: WebhookPlatform
  secret: string | null
  /** Overrides the preset's header (custom platforms). */
  header?: string | null
  /** Overrides the preset's encoding (custom platforms). */
  encoding?: SignatureEncoding | null
  /**
   * true → a request without a valid signature is rejected.
   * false → the signature is only checked when the platform sends one.
   */
  required: boolean
}

/**
 * Verify the HMAC-SHA256 signature of the raw body.
 *
 * With no secret configured the URL token is the only credential and every
 * request passes (that is how Zapier, Make and most internal tools post).
 * With a secret and `required`, an unsigned request is rejected — otherwise an
 * attacker could simply omit the header to skip verification.
 */
export function verifySignature(rawBody: string, headers: Headers, opts: SignatureOptions): SignatureCheck {
  const secret = opts.secret?.trim() ?? ""
  if (secret === "") return { ok: true }

  const headerName = (opts.header?.trim() || opts.platform.signatureHeader || "").toLowerCase()
  if (headerName === "") return { ok: true } // nothing to read a signature from

  const provided = headers.get(headerName)?.trim() ?? ""
  if (provided === "") return opts.required ? { ok: false, reason: "missing_signature" } : { ok: true }

  const encoding = opts.encoding ?? opts.platform.signatureEncoding
  // Accept either encoding of the same digest: platforms (and the people
  // wiring them up) disagree about hex vs base64, and both prove the secret.
  const expected = digest(rawBody, secret, encoding)
  const alternate = digest(rawBody, secret, encoding === "hex" ? "base64" : "hex")
  const stripped = provided.replace(/^sha256=/i, "")

  const ok =
    safeEqual(expected, stripped) ||
    safeEqual(alternate, stripped) ||
    safeEqual(expected.toLowerCase(), stripped.toLowerCase())

  return ok ? { ok: true } : { ok: false, reason: "invalid_signature" }
}

// ─── Event + delivery id ────────────────────────────────────────────────────

export function readEvent(
  platform: WebhookPlatform,
  headers: Headers,
  payload: Record<string, unknown>,
  headerOverride?: string | null,
  pathOverride?: string | null
): string | null {
  const header = (headerOverride?.trim() || platform.eventHeader || "").toLowerCase()
  if (header !== "") {
    const value = headers.get(header)?.trim()
    if (value) return value.slice(0, 128)
  }
  const path = pathOverride?.trim() || platform.eventPath
  if (path) {
    const value = payload[path] ?? readDotted(payload, path)
    if (value != null && typeof value !== "object") return String(value).slice(0, 128)
  }
  return null
}

/** Minimal dotted read, duplicated from webhook-payload to keep this module dependency-free. */
function readDotted(payload: Record<string, unknown>, path: string): unknown {
  let node: unknown = payload
  for (const part of path.split(".")) {
    if (node == null || typeof node !== "object") return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return node
}

export function readDeliveryId(platform: WebhookPlatform, headers: Headers): string | null {
  for (const name of platform.deliveryIdHeaders) {
    const value = headers.get(name)?.trim()
    if (value) return value.slice(0, 100)
  }
  return null
}

/**
 * Does `event` pass the configured filter? An empty filter accepts everything;
 * entries match case-insensitively, and a trailing `*` matches a prefix
 * ("orders/*" → orders/create, orders/paid).
 */
export function eventAllowed(event: string | null, filter: readonly string[] | null | undefined): boolean {
  const list = (filter ?? []).map((f) => String(f).trim().toLowerCase()).filter(Boolean)
  if (list.length === 0) return true
  const value = String(event ?? "").toLowerCase()
  if (value === "") return false
  return list.some((f) => (f.endsWith("*") ? value.startsWith(f.slice(0, -1)) : value === f))
}
