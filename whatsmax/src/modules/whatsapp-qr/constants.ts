/**
 * Shared constants for the QR-linked WhatsApp (Baileys) channel.
 *
 * This module — and everything under src/modules/whatsapp-qr — must stay free
 * of `baileys` imports so the web process and the test suite can use it without
 * pulling libsignal/protobufjs into a Next bundle. Anything that needs the
 * library lives in src/gateway.
 */

export const WHATSAPP_QR_CHANNEL = "whatsapp_qr" as const

/** ChannelAccount.provider value for a QR-linked account. */
export const WHATSAPP_QR_PROVIDER = "baileys" as const

/** InboundWebhookEvent.provider used for inbound dedupe (distinct from "whatsapp"). */
export const WHATSAPP_QR_DEDUPE_PROVIDER = "whatsapp_qr" as const

// ── Session status ──────────────────────────────────────────────────────────

export const QR_STATUSES = [
  "connecting",
  "qr_pending",
  "pairing_pending",
  "open",
  "closed",
  "logged_out",
  "banned",
  "error",
] as const

export type QrSessionStatus = (typeof QR_STATUSES)[number]

/** Statuses the gateway should try to (re)start on boot. */
export const RESTARTABLE_STATUSES: QrSessionStatus[] = [
  "connecting",
  "qr_pending",
  "pairing_pending",
  "open",
  "closed",
  "error",
]

/** Statuses that need the user to link the number again before anything works. */
export const TERMINAL_STATUSES: QrSessionStatus[] = ["logged_out", "banned"]

// ── QR lifecycle ────────────────────────────────────────────────────────────

/** WhatsApp rotates the QR roughly every 20s; we show 60s of slack. */
export const QR_TTL_MS = 60_000

/**
 * Stop regenerating after this many rotations. Baileys will otherwise emit a
 * fresh QR forever, holding a socket open for a user who walked away.
 */
export const QR_MAX_ATTEMPTS = 5

// ── Bridge (web ↔ gateway) ──────────────────────────────────────────────────

export const GATEWAY_REPLY_PREFIX = "waqr:reply:"
export const GATEWAY_OWNER_PREFIX = "waqr:owner:"
export const GATEWAY_SENT_PREFIX = "waqr:sent:"
export const GATEWAY_VERIFIED_PREFIX = "waqr:verified:"
export const BAILEYS_VERSION_KEY = "waqr:version"

/**
 * How long a synchronous send may wait for the gateway. Text sends land in
 * 0.3-2s; a 20MB video upload can take 10-15s on a slow uplink. Kept well
 * under the typical 60s proxy read timeout.
 */
export const GATEWAY_SEND_TIMEOUT_MS = Number(
  process.env.WHATSAPP_QR_SEND_TIMEOUT_MS || 20_000
)

/** Reply keys are short-lived; expire them so a lost waiter cannot leak memory. */
export const GATEWAY_REPLY_TTL_MS = 60_000

/** Owner lock TTL and renewal interval (renew well inside the TTL). */
export const OWNER_LOCK_TTL_SECONDS = 90
export const OWNER_LOCK_RENEW_MS = 30_000

/** A session whose owner heartbeat is older than this is considered orphaned. */
export const OWNER_STALE_MS = 3 * 60_000

// ── Pacing defaults ─────────────────────────────────────────────────────────

/**
 * Anti-ban defaults. These are conservative on purpose: the cost of being too
 * slow is a campaign that takes an extra day, the cost of being too fast is a
 * customer's number being banned by WhatsApp.
 */
export const DEFAULT_PACING = {
  dailyCap: 500,
  warmupDays: 14,
  warmupDay1Cap: 30,
  minDelayMs: 8_000,
  maxDelayMs: 25_000,
  typingSimulation: true,
  /** Local hours to pause campaign sends, [startHour, endHour). */
  quietHours: [22, 8] as [number, number] | null,
  /** Bulk number checks per day — `onWhatsApp` is riskier than sending. */
  verifyDailyCap: 1000,
} as const

/** Interactive sends (agent reply, auto-reply, automation) jitter only this much. */
export const INTERACTIVE_MIN_DELAY_MS = 300
export const INTERACTIVE_MAX_DELAY_MS = 1_200

// ── Number verification ─────────────────────────────────────────────────────

/** jids per onWhatsApp call. */
export const VERIFY_CHUNK_SIZE = 20

/** Delay between verification chunks (randomized within these bounds). */
export const VERIFY_MIN_GAP_MS = 3_000
export const VERIFY_MAX_GAP_MS = 6_000

/** Re-check a number only if the cached result is older than this. */
export const VERIFY_TTL_DAYS = 30

/**
 * Refuse bulk verification on a freshly linked number. Mass existence checks
 * from a brand-new device are one of the strongest ban signals there is.
 */
export const VERIFY_MIN_ACCOUNT_AGE_DAYS = 3

/** CSV upload guards, matching the contact importer. */
export const VERIFY_CSV_MAX_BYTES = 10 * 1024 * 1024
export const VERIFY_CSV_MAX_ROWS = 10_000

// ── Media ───────────────────────────────────────────────────────────────────

/** Same ceiling as the inbox upload route. */
export const MEDIA_MAX_BYTES = 20 * 1024 * 1024
