import { env } from "@/lib/env"
import { demoBlocked } from "@/lib/api"

/**
 * Demo mode (APP_DEMO_MODE). Blocks writes and masks contact PII on
 * serialization — the Next.js equivalent of the Laravel demo middleware
 * (EnsureNotDemoMode) plus App\Support\Demo / MasksDemoData.
 *
 * The raw `maskXxx()` functions always mask; the conditional `demoXxx()`
 * helpers only mask when demo mode is active, so a call site can use them
 * unconditionally (Demo::email($contact->email)).
 */

/** Character used to obscure masked portions of a value (Demo::DOT). */
const DOT = "•"

export function isDemo(): boolean {
  return env.demoMode
}

/**
 * Writes that stay available in demo mode — EnsureNotDemoMode::ALLOWED_ROUTE_NAMES
 * (`admin.clients.impersonate`, `admin.impersonation.stop`; login/logout go
 * through /api/auth and /api/v1/auth, neither of which the demo block covers).
 * Impersonation only switches the session, so a demo visitor can "Log in as
 * client" and return.
 */
const DEMO_ALLOWED_WRITES = [
  /^\/api\/admin\/clients\/\d+\/impersonate\/?$/,
  /^\/api\/admin\/impersonation\/stop\/?$/,
]

export function isDemoAllowedWrite(pathname: string): boolean {
  return DEMO_ALLOWED_WRITES.some((re) => re.test(pathname))
}

/** Throw a 403 if running in demo mode (call at the top of mutations). */
export function guardDemo(): void {
  if (env.demoMode) throw demoBlocked()
}

// ─── Raw maskers (always mask) ───────────────────────────────────────────────

export function maskPhone(value?: string | null): string {
  if (!value) return ""
  const plus = value.trim().startsWith("+") ? "+" : ""
  const digits = value.replace(/\D+/g, "")
  if (digits.length <= 4) return `${plus}${DOT.repeat(Math.max(digits.length, 2))}`
  return `${plus}${digits.slice(0, 2)}${DOT.repeat(digits.length - 4)}${digits.slice(-2)}`
}

export function maskEmail(value?: string | null): string {
  if (!value) return ""
  if (!value.includes("@")) return maskName(value)

  const at = value.indexOf("@")
  const local = value.slice(0, at)
  const domain = value.slice(at + 1)

  const maskedLocal =
    local.length <= 2
      ? `${local.slice(0, 1)}${DOT}`
      : `${local.slice(0, 2)}${DOT.repeat(Math.max(1, local.length - 2))}`

  const dot = domain.lastIndexOf(".")
  const tld = dot !== -1 ? domain.slice(dot) : ""

  return `${maskedLocal}@${DOT.repeat(3)}${tld}`
}

export function maskName(value?: string | null): string {
  if (!value || !value.trim()) return value ? value : ""
  return value
    .trim()
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? DOT : `${part[0]}${DOT.repeat(part.length - 1)}`))
    .join(" ")
}

export function maskText(value?: string | null): string {
  if (!value) return ""
  return (
    value
      // Emails first so their digits aren't caught by the phone pattern.
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, `${DOT.repeat(3)}@${DOT.repeat(3)}`)
      // Phone-like runs: optional + then 7+ digits possibly broken by separators.
      .replace(/\+?\d[\d\s\-().]{6,}\d/g, (m) => maskPhone(m))
  )
}

/** Redact every scalar value in an object/array (e.g. Contact custom_fields). */
export function maskArrayValues<T>(value: T): T {
  if (!value || typeof value !== "object") return value
  if (Array.isArray(value)) return value.map((v) => maskArrayValues(v)) as unknown as T
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== null && typeof v === "object") out[k] = maskArrayValues(v)
    else if (v === null || v === "" || typeof v === "boolean") out[k] = v
    else out[k] = DOT.repeat(6)
  }
  return out as T
}

/** Six dots for any set scalar — Demo::maskValue()'s `redact` type. */
export function maskRedact<T>(value: T): T | string {
  if (value === null || value === undefined) return value
  return typeof value === "object" ? value : DOT.repeat(6)
}

export type MaskType = "phone" | "email" | "name" | "text" | "array" | "redact" | "null"

/** Dispatch masking by type — Demo::maskValue(), used by maskFields(). */
export function maskValue(value: unknown, type: MaskType): unknown {
  if (value === null || value === undefined) return null
  switch (type) {
    case "phone":
      return maskPhone(String(value))
    case "email":
      return maskEmail(String(value))
    case "name":
      return maskName(String(value))
    case "text":
      return maskText(String(value))
    case "array":
      return maskArrayValues(value)
    case "null":
      return null
    case "redact":
      return maskRedact(value)
    default:
      return value
  }
}

// ─── Conditional helpers (no-op outside demo mode) ───────────────────────────

export const demoPhone = (v?: string | null) => (env.demoMode ? maskPhone(v) : (v ?? ""))
export const demoEmail = (v?: string | null) => (env.demoMode ? maskEmail(v) : (v ?? ""))
export const demoName = (v?: string | null) => (env.demoMode ? maskName(v) : (v ?? ""))
export const demoText = (v?: string | null) => (env.demoMode ? maskText(v) : (v ?? ""))

/**
 * Apply a MasksDemoData-style field map when in demo mode. Laravel masks inside
 * the model's toArray(); the port has no model layer, so every serializer that
 * emits these rows calls this instead.
 */
export function maskFields<T extends Record<string, unknown>>(
  row: T,
  map: Record<string, MaskType>
): T {
  if (!env.demoMode) return row
  const out: Record<string, unknown> = { ...row }
  for (const [key, type] of Object.entries(map)) {
    if (key in out) out[key] = maskValue(out[key], type)
  }
  return out as T
}

/** Contact::demoMask() — masks a contact-like object when in demo mode. */
export function maskContact<T extends Record<string, unknown>>(contact: T): T {
  return maskFields(contact, {
    phone_e164: "phone",
    email: "email",
    first_name: "name",
    last_name: "name",
    full_name: "name",
    custom_fields: "array",
    avatar: "null",
    avatar_url: "null",
  })
}

/**
 * Keys inside a provider payload that carry contact PII. WhatsApp and Meta echo
 * the customer's number and profile name back in every webhook envelope, and the
 * original text under `text.body` / `caption`.
 */
const PAYLOAD_PHONE_KEYS = new Set([
  "from",
  "to",
  "wa_id",
  "msisdn",
  "recipient_id",
  "phone_number",
  "display_phone_number",
])
const PAYLOAD_TEXT_KEYS = new Set(["body", "caption"])
const PAYLOAD_NAME_KEYS = new Set(["name", "profile_name", "sender_name"])

/**
 * Mask the PII a stored provider payload carries, leaving ids, urls and media
 * references intact so the thread still renders. Laravel's Message::demoMask
 * covers only the `body` column; the port masks the payload as well, because the
 * raw envelope is served to the browser with the message.
 */
function maskPayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => maskPayload(v))
  if (!value || typeof value !== "object") return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== null && typeof v === "object") out[k] = maskPayload(v)
    else if (typeof v !== "string") out[k] = v
    else if (PAYLOAD_PHONE_KEYS.has(k)) out[k] = maskPhone(v)
    else if (PAYLOAD_NAME_KEYS.has(k)) out[k] = maskName(v)
    else if (PAYLOAD_TEXT_KEYS.has(k)) out[k] = maskText(v)
    else out[k] = v
  }
  return out
}

/** Message::demoMask() / LeadActivity::demoMask() — free-text body. */
export function maskMessage<T extends Record<string, unknown>>(message: T): T {
  if (!env.demoMode) return message
  const masked = maskFields(message, { body: "text" })
  return "payload" in masked ? { ...masked, payload: maskPayload(masked.payload) } : masked
}

/** WhatsappPhoneNumber::demoMask(). */
export function maskPhoneNumber<T extends Record<string, unknown>>(row: T): T {
  return maskFields(row, {
    display_phone: "phone",
    verified_name: "name",
    requested_verified_name: "name",
  })
}
