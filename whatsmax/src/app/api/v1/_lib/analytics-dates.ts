/**
 * Pure date helpers for the analytics series (no DB import → unit-testable).
 * Everything is UTC so the series keys line up with MySQL `DATE()` values.
 */

export function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/**
 * Normalise a SQL `DATE(...)` value to `YYYY-MM-DD`.
 *
 * Prisma's `$queryRaw` returns MySQL DATE columns as JS `Date` objects (UTC
 * midnight) whose `String()` form is `"Fri Sep 18 2026 …"`, while other
 * drivers / `DATE_FORMAT()` return strings — accept both. Returns "" for
 * anything unparseable so the row is simply not matched.
 */
export function dateKey(value: unknown): string {
  if (value == null) return ""
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : ymd(value)
  const s = String(value).trim()
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s)
  if (m) return m[1]
  const parsed = new Date(s)
  return Number.isNaN(parsed.getTime()) ? "" : ymd(parsed)
}

/** One item per day in [from, to], zero-filled for the given keys. */
export function fillDateSeries(
  from: Date,
  to: Date,
  byDate: Record<string, Record<string, number>>,
  keys: string[]
): Record<string, number | string>[] {
  const out: Record<string, number | string>[] = []
  const cur = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()))
  while (cur <= end) {
    const key = ymd(cur)
    const item: Record<string, number | string> = { date: key }
    for (const k of keys) item[k] = byDate[key]?.[k] ?? 0
    out.push(item)
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return out
}

function parseDay(raw: string | null): Date | null {
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Resolve from/to query params → [from(startOfDay), to(endOfDay)] in UTC,
 * defaulting to the last 30 days. Unparseable values fall back to the default
 * instead of reaching SQL as an Invalid Date (which was a 500).
 */
export function rangeParams(url: URL, now: Date = new Date()): [Date, Date] {
  const from = parseDay(url.searchParams.get("from")) ?? new Date(now.getTime() - 29 * 86400_000)
  const to = parseDay(url.searchParams.get("to")) ?? new Date(now.getTime())
  from.setUTCHours(0, 0, 0, 0)
  to.setUTCHours(23, 59, 59, 999)
  return [from, to]
}
