import type { GatewayKey } from "./types"

/**
 * Pure credential-shape helpers for PaymentGatewayConfig.credentials — no DB or
 * crypto here so the admin API, the gateway loader and unit tests share one
 * implementation.
 *
 * Storage shape is Laravel's (PaymentGatewayConfig::getActiveCredentials):
 *
 *   { test: { publishable_key, secret_key, webhook_secret, … },
 *     live: { publishable_key, secret_key, webhook_secret, … } }
 *
 * Rows written by the first version of this port were a single FLAT map
 * (`{ secret_key: "…" }`, sometimes with provider-native key names such as
 * Paymob's `api_key`). Those are still readable: a flat map is treated as the
 * credential set of whichever mode the row is currently in.
 */

export type CredentialMode = "test" | "live"
export type CredentialSet = Record<string, string>
export interface CredentialSets {
  test: CredentialSet
  live: CredentialSet
}

/**
 * Provider-native key → the canonical key the Laravel registry stores it under
 * (BillingGatewayRegistry::registerFromDatabase). Resolution is bidirectional so
 * a gateway class can read either spelling.
 */
export const CREDENTIAL_ALIASES: Record<GatewayKey, Record<string, string>> = {
  stripe: {},
  paypal: { client_id: "publishable_key", client_secret: "secret_key", webhook_id: "webhook_secret" },
  paddle: { api_key: "secret_key" },
  razorpay: { key_id: "publishable_key", key_secret: "secret_key" },
  cashfree: { client_id: "publishable_key", client_secret: "secret_key" },
  tap: {},
  paystack: { public_key: "publishable_key" },
  xendit: { webhook_token: "webhook_secret" },
  paymob: {
    api_key: "secret_key",
    hmac_secret: "webhook_secret",
    integration_id: "publishable_key",
  },
  myfatoorah: { api_key: "secret_key" },
  mollie: { api_key: "secret_key" },
  square: {
    access_token: "secret_key",
    location_id: "publishable_key",
    signature_key: "webhook_secret",
  },
  mercadopago: { access_token: "secret_key" },
  iyzico: { api_key: "publishable_key", merchant_id: "webhook_secret" },
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

function toStringMap(v: unknown): CredentialSet {
  if (!isPlainObject(v)) return {}
  const out: CredentialSet = {}
  for (const [k, val] of Object.entries(v)) {
    if (val === null || val === undefined || isPlainObject(val) || Array.isArray(val)) continue
    out[k] = String(val)
  }
  return out
}

/** True when the decrypted blob already has Laravel's `{test, live}` shape. */
export function isNestedCredentials(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false
  return isPlainObject(raw.test) || isPlainObject(raw.live)
}

/**
 * Normalize a decrypted credentials blob to `{test, live}`. A legacy flat map is
 * assigned to the row's ACTIVE mode (the only mode it could ever have been used
 * in), leaving the other mode empty.
 */
export function splitCredentialSets(raw: unknown, testMode: boolean): CredentialSets {
  if (isNestedCredentials(raw)) {
    const r = raw as Record<string, unknown>
    return { test: toStringMap(r.test), live: toStringMap(r.live) }
  }
  const flat = toStringMap(raw)
  return testMode ? { test: flat, live: {} } : { test: {}, live: flat }
}

/**
 * Fill canonical keys from provider-native aliases and vice versa, so both
 * `creds.secret_key` and e.g. `creds.api_key` resolve for a Paymob row no matter
 * which spelling was saved. Existing non-empty values are never overwritten.
 */
export function applyCredentialAliases(gateway: GatewayKey, set: CredentialSet): CredentialSet {
  const out: CredentialSet = { ...set }
  const aliases = CREDENTIAL_ALIASES[gateway] ?? {}
  for (const [alias, canonical] of Object.entries(aliases)) {
    if (!out[canonical] && out[alias]) out[canonical] = out[alias]
    if (!out[alias] && out[canonical]) out[alias] = out[canonical]
  }
  return out
}

/** Re-key a (possibly legacy) set onto canonical keys only — used when saving. */
export function canonicalizeCredentialSet(gateway: GatewayKey, set: CredentialSet): CredentialSet {
  const aliases = CREDENTIAL_ALIASES[gateway] ?? {}
  const out: CredentialSet = {}
  // Canonical spellings first; an alias only fills a canonical key that is empty.
  for (const [k, v] of Object.entries(set)) {
    if (aliases[k] === undefined) out[k] = v
  }
  for (const [k, v] of Object.entries(set)) {
    const canonical = aliases[k]
    if (canonical !== undefined && !out[canonical]) out[canonical] = v
  }
  return out
}

/** Active-mode credentials with aliases applied (getActiveCredentials). */
export function resolveActiveCredentials(
  gateway: GatewayKey,
  raw: unknown,
  testMode: boolean
): CredentialSet {
  const sets = splitCredentialSets(raw, testMode)
  return applyCredentialAliases(gateway, sets[testMode ? "test" : "live"])
}

/** PaymentGatewayConfig::hasActiveCredentials — a non-empty `secret_key`. */
export function hasSecret(gateway: GatewayKey, set: CredentialSet): boolean {
  return (applyCredentialAliases(gateway, set).secret_key ?? "") !== ""
}
