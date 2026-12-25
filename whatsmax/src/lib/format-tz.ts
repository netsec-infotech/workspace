/**
 * Timezone-aware date formatting — port of Laravel's resources/js/Utils/datetime.js
 * (`formatInTz`, `formatDateTz`, `formatTimeTz`). Pure and isomorphic: usable from
 * RSC pages, route handlers and client components alike.
 *
 * The user's IANA zone (`users.timezone`) reaches client components through
 * `useTimezone()` in `@/components/timezone-provider`.
 */

export const DEFAULT_TIMEZONE = "UTC"

type DateInput = string | number | Date | null | undefined

/** True when `tz` is an IANA zone this runtime can format (mirrors `timezone:all`). */
export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** `tz` when valid, otherwise the fallback (UTC). */
export function resolveTimezone(tz: unknown, fallback = DEFAULT_TIMEZONE): string {
  return isValidTimezone(tz) ? tz : fallback
}

/** Every IANA zone known to the runtime, with a short fallback for old engines. */
export function allTimezones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }
  if (typeof intl.supportedValuesOf === "function") {
    const zones = intl.supportedValuesOf("timeZone")
    return zones.includes("UTC") ? zones : ["UTC", ...zones]
  }
  return [
    "UTC",
    "Asia/Dhaka",
    "America/New_York",
    "America/Los_Angeles",
    "Europe/London",
    "Asia/Kolkata",
    "Asia/Dubai",
    "Asia/Bangkok",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Auckland",
    "America/Chicago",
    "America/Sao_Paulo",
    "Europe/Paris",
    "Europe/Berlin",
    "Africa/Cairo",
    "Asia/Singapore",
    "Asia/Shanghai",
  ]
}

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function format(
  value: DateInput,
  tz: string | null | undefined,
  options: Intl.DateTimeFormatOptions
): string {
  const d = toDate(value)
  if (!d) return ""
  // A fixed locale keeps server and client renders identical (no hydration drift).
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: resolveTimezone(tz), ...options }).format(d)
  } catch {
    return new Intl.DateTimeFormat("en-US", { timeZone: DEFAULT_TIMEZONE, ...options }).format(d)
  }
}

/** "May 4, 2026, 3:30 PM GMT+6" — date, time and zone abbreviation. */
export function formatInTz(
  value: DateInput,
  tz?: string | null,
  options: Intl.DateTimeFormatOptions = {}
): string {
  return format(value, tz, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    ...options,
  })
}

/** "May 4, 2026, 3:30 PM" — like formatInTz without the zone suffix. */
export function formatDateTimeTz(value: DateInput, tz?: string | null): string {
  return format(value, tz, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

/** "May 4, 2026" */
export function formatDateTz(value: DateInput, tz?: string | null): string {
  return format(value, tz, { year: "numeric", month: "short", day: "numeric" })
}

/** "3:30 PM" */
export function formatTimeTz(value: DateInput, tz?: string | null): string {
  return format(value, tz, { hour: "2-digit", minute: "2-digit" })
}

/** "GMT+6" style offset label for a zone (used by the timezone picker). */
export function timezoneOffsetLabel(tz: string, at: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: tz,
      timeZoneName: "shortOffset",
    }).formatToParts(at)
    return parts.find((p) => p.type === "timeZoneName")?.value ?? ""
  } catch {
    return ""
  }
}
