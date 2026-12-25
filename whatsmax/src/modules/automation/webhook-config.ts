/**
 * The webhook-trigger settings that live inside `automations.trigger_config`.
 *
 * Kept in the existing JSON column rather than new columns: the builder already
 * round-trips trigger_config on every save, so the platform preset, field
 * mapping and event filter ride along with no extra plumbing.
 *
 * The signing secret is the exception — it is stored encrypted and NEVER sent
 * back to the browser. Three functions guard that:
 *
 *   readWebhookConfig    → server side, secret decrypted (the intake route)
 *   publicWebhookConfig  → browser side, secret replaced by `has_secret`
 *   mergeWebhookConfig   → save side, keeps the stored secret when the client
 *                          round-trips `has_secret` instead of a new value
 */

import { decrypt, encrypt } from "@/lib/crypto"
import { DEFAULT_PLATFORM, WEBHOOK_PLATFORMS, type SignatureEncoding } from "./webhook-platforms"

export const WEBHOOK_CONFIG_KEY = "webhook"

export interface WebhookMapping {
  email?: string | null
  phone?: string | null
  first_name?: string | null
  last_name?: string | null
}

/** Server-side shape, secret in the clear. */
export interface WebhookConfig {
  platform: string
  secret: string | null
  require_signature: boolean
  signature_header: string | null
  signature_encoding: SignatureEncoding | null
  event_header: string | null
  event_path: string | null
  events: string[]
  mapping: WebhookMapping
  /** Create a contact from the payload when none matches. */
  create_contact: boolean
}

/** Browser-side shape: no secret, just whether one is set. */
export type PublicWebhookConfig = Omit<WebhookConfig, "secret"> & { has_secret: boolean }

export const DEFAULT_WEBHOOK_CONFIG: WebhookConfig = {
  platform: DEFAULT_PLATFORM,
  secret: null,
  require_signature: false,
  signature_header: null,
  signature_encoding: null,
  event_header: null,
  event_path: null,
  events: [],
  mapping: {},
  create_contact: false,
}

type Json = Record<string, unknown>

function asRecord(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {}
}

function str(value: unknown, max = 128): string | null {
  if (value == null) return null
  const s = String(value).trim()
  return s === "" ? null : s.slice(0, max)
}

function bool(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1"
}

function strList(value: unknown, max = 40): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,\n]/)
      : []
  const out: string[] = []
  for (const item of raw) {
    const s = String(item ?? "").trim()
    if (s !== "" && !out.includes(s)) out.push(s.slice(0, 128))
    if (out.length >= max) break
  }
  return out
}

function readMapping(value: unknown): WebhookMapping {
  const m = asRecord(value)
  const out: WebhookMapping = {}
  for (const key of ["email", "phone", "first_name", "last_name"] as const) {
    const path = str(m[key], 190)
    if (path) out[key] = path
  }
  return out
}

function readEncoding(value: unknown): SignatureEncoding | null {
  const s = String(value ?? "").trim().toLowerCase()
  return s === "hex" || s === "base64" ? s : null
}

function readPlatform(value: unknown): string {
  const s = String(value ?? "").trim().toLowerCase()
  return s in WEBHOOK_PLATFORMS ? s : DEFAULT_PLATFORM
}

/**
 * Decrypt the stored secret. Written before AES or with a different key, it
 * cannot be recovered — treat that as "no secret" rather than failing the
 * webhook, otherwise every delivery 401s with no way for the user to see why.
 */
function readSecret(value: unknown): string | null {
  const cipher = typeof value === "string" ? value.trim() : ""
  if (cipher === "") return null
  try {
    const plain = decrypt(cipher).trim()
    return plain === "" ? null : plain
  } catch {
    console.warn("[automation-webhook] stored signing secret could not be decrypted — ignoring")
    return null
  }
}

/** Server-side config for an automation's trigger_config JSON. */
export function readWebhookConfig(triggerConfig: unknown): WebhookConfig {
  const raw = asRecord(asRecord(triggerConfig)[WEBHOOK_CONFIG_KEY])
  return {
    platform: readPlatform(raw.platform),
    secret: readSecret(raw.secret),
    require_signature: bool(raw.require_signature),
    signature_header: str(raw.signature_header, 64),
    signature_encoding: readEncoding(raw.signature_encoding),
    event_header: str(raw.event_header, 64),
    event_path: str(raw.event_path, 190),
    events: strList(raw.events),
    mapping: readMapping(raw.mapping),
    create_contact: bool(raw.create_contact),
  }
}

/** Same config with the secret stripped — safe to hand to the builder. */
export function publicWebhookConfig(triggerConfig: unknown): PublicWebhookConfig {
  const config = readWebhookConfig(triggerConfig)
  const { secret, ...rest } = config
  return { ...rest, has_secret: secret != null }
}

/**
 * trigger_config as the client may see it: every other key untouched, the
 * webhook block replaced by its secret-free form. Used by every read path that
 * serialises an automation (index, builder page, v1 API).
 */
export function sanitizeTriggerConfig(triggerConfig: unknown): Json {
  const base = asRecord(triggerConfig)
  if (!(WEBHOOK_CONFIG_KEY in base)) return base
  return { ...base, [WEBHOOK_CONFIG_KEY]: publicWebhookConfig(base) }
}

/**
 * Fold an incoming webhook block onto the stored one.
 *
 * `secret`:
 *   a non-empty string → replaces the stored secret (encrypted here)
 *   null               → clears it (the user pressed "remove")
 *   absent / ""        → stored secret is kept, because the browser never had it
 */
export function mergeWebhookConfig(storedTriggerConfig: unknown, incomingTriggerConfig: unknown): Json {
  const incoming = asRecord(incomingTriggerConfig)
  if (!(WEBHOOK_CONFIG_KEY in incoming)) return incoming

  const stored = asRecord(asRecord(storedTriggerConfig)[WEBHOOK_CONFIG_KEY])
  const next = asRecord(incoming[WEBHOOK_CONFIG_KEY])

  const block: Json = {
    platform: readPlatform(next.platform),
    require_signature: bool(next.require_signature),
    signature_header: str(next.signature_header, 64),
    signature_encoding: readEncoding(next.signature_encoding),
    event_header: str(next.event_header, 64),
    event_path: str(next.event_path, 190),
    events: strList(next.events),
    mapping: readMapping(next.mapping),
    create_contact: bool(next.create_contact),
  }

  if (typeof next.secret === "string" && next.secret.trim() !== "") {
    block.secret = encrypt(next.secret.trim().slice(0, 255))
  } else if (next.secret === null) {
    block.secret = null
  } else if (typeof stored.secret === "string" && stored.secret !== "") {
    block.secret = stored.secret
  }

  return { ...incoming, [WEBHOOK_CONFIG_KEY]: block }
}
