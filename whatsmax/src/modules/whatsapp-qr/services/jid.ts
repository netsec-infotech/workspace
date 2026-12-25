/**
 * WhatsApp JID <-> phone number conversion. Pure, no `baileys` import, so the
 * web process and unit tests can use it freely.
 *
 * A JID looks like `8801700000000@s.whatsapp.net` for a person,
 * `120363000000000000@g.us` for a group, and `12345678901234@lid` for a
 * "linked identity" — an opaque id WhatsApp hands out instead of a phone number
 * in some conversations. A LID carries no phone number at all, so it must never
 * be turned into one.
 */

export const USER_JID_SUFFIX = "@s.whatsapp.net"
export const GROUP_JID_SUFFIX = "@g.us"
export const LID_JID_SUFFIX = "@lid"
export const BROADCAST_JID = "status@broadcast"

/** Strip the device/agent part WhatsApp appends: `123:4@s.whatsapp.net`. */
export function normalizeJid(jid: string | null | undefined): string {
  if (!jid) return ""
  const trimmed = jid.trim()
  if (!trimmed.includes("@")) return trimmed
  const [user, server] = trimmed.split("@", 2)
  // Drop ":device" and any "_" suffix WhatsApp uses on some jids.
  const bare = user.split(":")[0].split("_")[0]
  return `${bare}@${server}`
}

export function isGroupJid(jid: string | null | undefined): boolean {
  return !!jid && normalizeJid(jid).endsWith(GROUP_JID_SUFFIX)
}

export function isLidJid(jid: string | null | undefined): boolean {
  return !!jid && normalizeJid(jid).endsWith(LID_JID_SUFFIX)
}

export function isBroadcastJid(jid: string | null | undefined): boolean {
  return normalizeJid(jid) === BROADCAST_JID
}

export function isUserJid(jid: string | null | undefined): boolean {
  return !!jid && normalizeJid(jid).endsWith(USER_JID_SUFFIX)
}

/**
 * E.164 phone -> user JID. Accepts `+8801700000000`, `8801700000000`, or a jid
 * that is already well-formed. Returns "" when there is nothing usable, so
 * callers fail loudly rather than sending to a malformed address.
 */
export function toJid(phoneOrJid: string | null | undefined): string {
  if (!phoneOrJid) return ""
  const value = phoneOrJid.trim()
  if (value.includes("@")) return normalizeJid(value)

  const digits = value.replace(/[^\d]/g, "")
  if (!digits) return ""
  return `${digits}${USER_JID_SUFFIX}`
}

/**
 * User JID -> E.164 phone, or null when the jid carries no phone number
 * (groups, LIDs, broadcast). Never fabricates a number: a LID that looks like
 * digits is NOT a phone number, and treating it as one creates a contact that
 * can never be messaged.
 */
export function jidToPhone(jid: string | null | undefined): string | null {
  const normalized = normalizeJid(jid)
  if (!normalized || !normalized.endsWith(USER_JID_SUFFIX)) return null

  const digits = normalized.slice(0, -USER_JID_SUFFIX.length).replace(/[^\d]/g, "")
  // E.164 allows at most 15 digits; a country code needs at least 1 plus a
  // subscriber number. Anything outside that is not a phone number.
  if (digits.length < 7 || digits.length > 15) return null
  if (digits.startsWith("0")) return null
  return `+${digits}`
}

/** The group id portion of a group jid, or null. */
export function groupIdFromJid(jid: string | null | undefined): string | null {
  const normalized = normalizeJid(jid)
  if (!normalized.endsWith(GROUP_JID_SUFFIX)) return null
  return normalized.slice(0, -GROUP_JID_SUFFIX.length) || null
}

/** Digits only — what `requestPairingCode` expects (no `+`, no separators). */
export function pairingDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/[^\d]/g, "")
}
