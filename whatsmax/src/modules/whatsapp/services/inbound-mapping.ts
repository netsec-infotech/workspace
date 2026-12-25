import { createHash, timingSafeEqual } from "crypto"

/**
 * Pure helpers for the WhatsApp inbound webhook processor — no database or
 * network access, so they are unit-testable in isolation. Port of the mapping
 * logic inside WhatsappDriver::processInboundMessage / processStatusUpdate and
 * WhatsappWebhookController::entryEventKey.
 */

export interface WaMessage {
  id?: string
  from?: string
  timestamp?: string | number
  type?: string
  [k: string]: unknown
}

export interface WaStatus {
  id?: string
  status?: string
  recipient_id?: string
  errors?: { title?: string; message?: string; code?: number }[]
  [k: string]: unknown
}

export type MappedStatus = "sent" | "delivered" | "read" | "failed"

/** Message types persisted as-is; anything else is stored as `unsupported`. */
export const ALLOWED_INBOUND_TYPES = [
  "text",
  "template",
  "media",
  "interactive",
  "reaction",
  "image",
  "video",
  "document",
  "audio",
  "location",
  "contacts",
  "sticker",
  "order",
  "poll",
  "event",
  "unsupported",
] as const

export type InboundMessageType = (typeof ALLOWED_INBOUND_TYPES)[number]

/** Mirrors WhatsappDriver's `$allowedTypes` guard (else → `unsupported`). */
export function mapInboundType(type: string | undefined | null): InboundMessageType {
  const t = type || "text"
  return (ALLOWED_INBOUND_TYPES as readonly string[]).includes(t)
    ? (t as InboundMessageType)
    : "unsupported"
}

const asObj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string | null =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : null

/**
 * Human-readable body for every inbound message type — port of the body
 * coalescing chain + type-specific fallbacks in WhatsappDriver.php:261-295.
 */
export function extractInboundBody(msg: WaMessage): string {
  const type = msg.type || "text"
  const interactive = asObj(msg.interactive)
  const typed = asObj(msg[type])
  const errors = Array.isArray(msg.errors) ? (msg.errors as unknown[]) : []

  const body =
    str(asObj(msg.text).body) ??
    str(asObj(msg.button).text) ??
    str(asObj(interactive.button_reply).title) ??
    str(asObj(interactive.list_reply).title) ??
    str(typed.caption) ??
    str(msg.caption) ??
    str(asObj(errors[0]).title)

  if (body !== null && body !== "") return body

  switch (type) {
    case "location": {
      const loc = asObj(msg.location)
      const coords =
        loc.latitude !== undefined && loc.latitude !== null &&
        loc.longitude !== undefined && loc.longitude !== null
          ? `${loc.latitude},${loc.longitude}`
          : null
      const parts = [str(loc.name), str(loc.address), coords].filter(Boolean)
      return parts.length ? parts.join(", ") : "📍 Location"
    }
    case "contacts": {
      const first = Array.isArray(msg.contacts) ? asObj((msg.contacts as unknown[])[0]) : {}
      const name = str(asObj(first.name).formatted_name)
      return name ? `👤 ${name}` : "👤 Contact"
    }
    case "poll":
      return `📊 ${
        str(asObj(msg.poll).question) ?? str(asObj(interactive.poll_creation).name) ?? "Poll"
      }`
    case "event": {
      const ev = asObj(msg.event)
      return `📅 ${str(ev.title) ?? str(ev.name) ?? "Event"}`
    }
    case "image":
      return "🖼 Image"
    case "video":
      return "🎬 Video"
    case "audio":
      return "🎤 Audio"
    case "document":
      return `📄 ${str(asObj(msg.document).filename) ?? "Document"}`
    case "sticker":
      return "😊 Sticker"
    case "reaction":
      return str(asObj(msg.reaction).emoji) || "👍"
    default:
      return ""
  }
}

/** `sent_at` from Meta's unix-seconds `timestamp`, falling back to now. */
export function inboundSentAt(msg: WaMessage, now: Date = new Date()): Date {
  const ts = Number(msg.timestamp)
  if (!Number.isFinite(ts) || ts <= 0) return now
  return new Date(ts * 1000)
}

// ── Delivery statuses ────────────────────────────────────────────────────────

const STATUS_MAP: Record<string, MappedStatus> = {
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
}

/** Status priority — never downgrade (e.g. delivered → sent). */
export const STATUS_PRIORITY: Record<string, number> = {
  queued: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
}

export function mapStatus(status: string | undefined | null): MappedStatus | null {
  return status ? (STATUS_MAP[status] ?? null) : null
}

/** True when `next` may replace `current` (equal priority is allowed, like Laravel's `>=`). */
export function shouldApplyStatus(current: string | null | undefined, next: MappedStatus): boolean {
  return (STATUS_PRIORITY[next] ?? 0) >= (STATUS_PRIORITY[current ?? ""] ?? 0)
}

export interface RecipientSnapshot {
  status: string
  sent_at: Date | null
  delivered_at: Date | null
  read_at: Date | null
}

export interface RecipientPatch {
  status: MappedStatus
  sent_at?: Date
  delivered_at?: Date
  read_at?: Date
  failed_reason?: string
}

/**
 * Patch for a `campaign_recipients` row given a status webhook, or null when
 * the update would be a downgrade. Back-fills the earlier timestamps when Meta
 * skips a transition (e.g. `read` arriving without `delivered`).
 * Port of WhatsappDriver::processStatusUpdate step 2.
 */
export function buildRecipientPatch(
  recipient: RecipientSnapshot,
  mapped: MappedStatus,
  status: WaStatus,
  now: Date = new Date()
): RecipientPatch | null {
  if (!shouldApplyStatus(recipient.status, mapped)) return null

  const patch: RecipientPatch = { status: mapped }
  if (mapped === "sent" || mapped === "delivered" || mapped === "read") {
    if (!recipient.sent_at) patch.sent_at = now
  }
  if (mapped === "delivered" || mapped === "read") {
    if (!recipient.delivered_at) patch.delivered_at = now
  }
  if (mapped === "read" && !recipient.read_at) patch.read_at = now
  if (mapped === "failed") {
    const err = Array.isArray(status.errors) ? status.errors[0] : undefined
    patch.failed_reason = String(err?.title ?? err?.message ?? "unknown").slice(0, 512)
  }
  return patch
}

// ── Webhook intake ───────────────────────────────────────────────────────────

/**
 * Stable idempotency key for a webhook entry, built from the events it carries
 * (message ids, status transitions). `entry.id` is the WABA id — identical for
 * every webhook of that account — so it is never used on its own.
 * Returns null when the entry carries no identifiable event (caller fails open).
 */
export function entryEventKey(entry: Record<string, unknown>): string | null {
  const parts: string[] = []
  const changes = Array.isArray(entry.changes) ? (entry.changes as unknown[]) : []

  for (const change of changes) {
    const value = asObj(asObj(change).value)
    for (const message of Array.isArray(value.messages) ? (value.messages as unknown[]) : []) {
      const id = str(asObj(message).id)
      if (id) parts.push(`m:${id}`)
    }
    for (const status of Array.isArray(value.statuses) ? (value.statuses as unknown[]) : []) {
      const s = asObj(status)
      const id = str(s.id)
      // Keyed on id + status so each transition is processed once.
      if (id) parts.push(`s:${id}:${str(s.status) ?? ""}`)
    }
  }

  if (parts.length) {
    parts.sort()
    return createHash("sha256").update(parts.join("|")).digest("hex")
  }

  if (changes.length === 0) return null
  const blob = JSON.stringify(changes)
  // sha256 hex is 64 chars; the prefix keeps the key inside event_id VARCHAR(128).
  const prefix = (str(entry.id) ?? "waba").slice(0, 60)
  return `${prefix}:${createHash("sha256").update(blob).digest("hex")}`
}

/** Timing-safe string comparison (hash_equals). */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ba.length !== bb.length) return false
  return timingSafeEqual(ba, bb)
}
