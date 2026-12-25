/**
 * Pure timezone helpers for the social module — port of the pieces of
 * resources/js/Utils/datetime.js the composer / calendar rely on. No server
 * imports: shared by RSC pages, services and client components.
 */

const DATETIME_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/

function partsInTz(instant: number, timeZone: string): Record<string, string> {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
  return Object.fromEntries(dtf.formatToParts(new Date(instant)).map((p) => [p.type, p.value]))
}

/** Offset (ms, east-positive) of `timeZone` at the UTC instant. 0 for unknown zones. */
export function tzOffsetAt(instant: number, timeZone: string): number {
  try {
    const p = partsInTz(instant, timeZone)
    const asUtc = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour) % 24,
      Number(p.minute),
      Number(p.second)
    )
    return asUtc - instant
  } catch {
    return 0
  }
}

/** UTC instant (ms) of a wall-clock time expressed as if it were UTC, in `timeZone`. */
export function wallClockToUtcMs(wallClockAsUtc: number, timeZone: string): number {
  // Two passes settle DST edges: guess with the offset at the naive instant.
  const first = tzOffsetAt(wallClockAsUtc, timeZone)
  const second = tzOffsetAt(wallClockAsUtc - first, timeZone)
  return wallClockAsUtc - second
}

/**
 * `datetime-local` wall-clock value in `tz` → UTC ISO string.
 *   tzLocalToUtcIso("2026-05-04T15:30", "Asia/Dhaka") → "2026-05-04T09:30:00.000Z"
 */
export function tzLocalToUtcIso(local: string | null | undefined, tz: string): string | null {
  if (!local) return null
  const m = DATETIME_LOCAL_RE.exec(local)
  if (!m) return null
  const [, y, mo, d, h, mi, s] = m
  const naive = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0))
  return new Date(wallClockToUtcMs(naive, tz || "UTC")).toISOString()
}

/** UTC ISO string → `datetime-local` wall-clock value in `tz`. */
export function utcToTzLocal(utc: string | null | undefined, tz: string): string {
  if (!utc) return ""
  const d = new Date(utc)
  if (Number.isNaN(d.getTime())) return ""
  let p: Record<string, string>
  try {
    p = partsInTz(d.getTime(), tz || "UTC")
  } catch {
    p = partsInTz(d.getTime(), "UTC")
  }
  const hour = p.hour === "24" ? "00" : p.hour
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`
}

/** "YYYY-MM-DD" calendar day of a UTC instant in `tz` (calendar grid bucketing). */
export function dayKeyInTz(utc: string | Date, tz: string): string {
  const iso = typeof utc === "string" ? utc : utc.toISOString()
  return utcToTzLocal(iso, tz).slice(0, 10)
}

/** "YYYY-MM" of the current month in `tz`. */
export function currentMonthInTz(tz: string, now: Date = new Date()): string {
  return utcToTzLocal(now.toISOString(), tz).slice(0, 7)
}

/**
 * UTC bounds of a calendar month in `tz` — Laravel builds the month in the
 * user's TZ, then converts to UTC (SocialPostController@calendar).
 */
export function monthBoundsUtc(month: string, tz: string): { start: Date; end: Date } {
  const [year, mon] = month.split("-").map(Number)
  return {
    start: new Date(wallClockToUtcMs(Date.UTC(year, mon - 1, 1, 0, 0, 0), tz)),
    end: new Date(wallClockToUtcMs(Date.UTC(year, mon, 0, 23, 59, 59), tz)),
  }
}

/** "May 4, 2026, 3:30 PM GMT+6" */
export function formatInTz(utc: string | null | undefined, tz: string): string {
  if (!utc) return ""
  const d = new Date(utc)
  if (Number.isNaN(d.getTime())) return ""
  const opts: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }
  try {
    return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: tz || "UTC" }).format(d)
  } catch {
    return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(d)
  }
}
