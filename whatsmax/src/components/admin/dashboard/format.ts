/**
 * Formatting helpers for the admin dashboard — port of the `usd()` /
 * `fromCents()` / `relativeDate()` helpers at the top of Laravel's
 * `Pages/Admin/Dashboard.jsx`. Kept free of `"use client"` so both the server
 * page and the client charts can call them.
 */

/** Compact dollars: `$1.2M`, `$3.4K`, `$12.50`. */
export function usd(amount: number | null | undefined): string {
  const n = Number(amount || 0)
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`
  return `$${n.toFixed(2)}`
}

export function fromCents(cents: number | null | undefined): string {
  return usd((cents || 0) / 100)
}

/** Uncompacted dollars for tooltips and data tables, where precision matters. */
export function usdExact(amount: number): string {
  return `$${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** `14 Sep` from an ISO timestamp; an em dash when there is none. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

/** Parse a `YYYY-MM-DD` key as a local date (the `Date` constructor reads it as UTC). */
export function parseDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  sms: "SMS",
  email: "Email",
  telegram: "Telegram",
  messenger: "Messenger",
  instagram: "Instagram",
  webchat: "Web chat",
  web_chat: "Web chat",
  livechat: "Live chat",
  unknown: "Unknown",
}

/** `whatsapp` → `WhatsApp`; anything unmapped is title-cased. */
export function channelLabel(channel: string): string {
  const known = CHANNEL_LABELS[channel.toLowerCase()]
  if (known) return known
  const words = channel.replace(/[_-]+/g, " ").trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown"
}
