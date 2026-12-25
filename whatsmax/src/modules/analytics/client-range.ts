/**
 * Pure date-range / series math for the client analytics service — the parts
 * of App\Services\AnalyticsService that do not touch the database
 * (`fillDateSeries`, `slaMetrics` percentile maths, DashboardController's
 * `pctDelta` and window arithmetic). Kept free of Prisma so it can be unit
 * tested without I/O.
 *
 * Days are SERVER-LOCAL calendar days, matching Carbon's startOfDay()/endOfDay()
 * in the app timezone. Keys are built from local date parts, never
 * `toISOString()`: the ISO form is UTC, so away from Greenwich an evening row
 * would land in the wrong bucket and the last column would run short.
 */

export type DateRange = { from: Date; to: Date }

/** Longest window a report will render — guards the day loop against `from=0001-01-01`. */
export const MAX_RANGE_DAYS = 731

const DAY_MS = 86_400_000

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

export function startOfDay(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

export function endOfDay(date: Date): Date {
  const d = new Date(date)
  d.setHours(23, 59, 59, 999)
  return d
}

/** Parse a `YYYY-MM-DD` (or any Date-parsable) query value as a LOCAL day. */
export function parseDay(value: string | null | undefined): Date | null {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    // Reject overflow such as 2026-02-31 rolling into March.
    if (d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null
    return d
  }
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Last `days` days, inclusive of today — DashboardController's `$from/$to`. */
export function presetRange(days: number, now: Date = new Date()): DateRange {
  const from = startOfDay(now)
  from.setDate(from.getDate() - (days - 1))
  return { from, to: endOfDay(now) }
}

/**
 * `from`/`to` query params → [startOfDay(from), endOfDay(to)], defaulting to
 * the last 30 days. Mirrors the four Reports\*ReportController preambles, plus
 * two guards Laravel lacks: a reversed range is swapped and the span is capped.
 */
export function resolveRange(
  params: { from?: string | null; to?: string | null },
  now: Date = new Date()
): DateRange {
  const fallback = presetRange(30, now)
  let from = startOfDay(parseDay(params.from) ?? fallback.from)
  let to = endOfDay(parseDay(params.to) ?? fallback.to)
  if (from > to) [from, to] = [startOfDay(to), endOfDay(from)]
  if (countDays({ from, to }) > MAX_RANGE_DAYS) {
    from = startOfDay(to)
    from.setDate(from.getDate() - (MAX_RANGE_DAYS - 1))
  }
  return { from, to }
}

/** The equally long window immediately before `range` (for deltas). */
export function previousRange(range: DateRange): DateRange {
  const days = countDays(range)
  const to = endOfDay(range.from)
  to.setDate(to.getDate() - 1)
  const from = startOfDay(to)
  from.setDate(from.getDate() - (days - 1))
  return { from, to }
}

/** Number of calendar days the range covers, inclusive. */
export function countDays(range: DateRange): number {
  // Round, not floor: a DST change makes one of the days 23 or 25 hours long.
  return Math.round((startOfDay(range.to).getTime() - startOfDay(range.from).getTime()) / DAY_MS) + 1
}

/** Every local day in the range, oldest first. */
export function eachDay(range: DateRange): Date[] {
  const out: Date[] = []
  const cur = startOfDay(range.from)
  const end = startOfDay(range.to)
  while (cur <= end && out.length < MAX_RANGE_DAYS) {
    out.push(new Date(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

/** `{ from: "YYYY-MM-DD", to: "YYYY-MM-DD" }` — the controllers' `dateRange` prop. */
export function rangeToParams(range: DateRange): { from: string; to: string } {
  return { from: dayKey(range.from), to: dayKey(range.to) }
}

/**
 * Fill a day series with zeros for missing dates — AnalyticsService::fillDateSeries.
 * `byDate`: `{ "YYYY-MM-DD": { key: value } }`.
 */
export function fillDateSeries<K extends string>(
  range: DateRange,
  byDate: Record<string, Partial<Record<K, number>>>,
  keys: readonly K[]
): ({ date: string } & Record<K, number>)[] {
  return eachDay(range).map((day) => {
    const date = dayKey(day)
    const item = { date } as { date: string } & Record<K, number>
    for (const key of keys) {
      ;(item as Record<string, number | string>)[key] = Number(byDate[date]?.[key] ?? 0)
    }
    return item
  })
}

/**
 * Percentage change between two periods; null when there is no comparable
 * baseline. Mirrors DashboardController::pctDelta (previous <= 0 → 100 when
 * anything happened, otherwise null).
 */
export function pctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

export type SlaPoint = {
  date: string
  median_seconds: number | null
  p95_seconds: number | null
  count: number
}

/**
 * Median + P95 per day — AnalyticsService::slaMetrics. Same index choice as
 * Laravel: median = values[floor(n/2)], p95 = values[ceil(n*0.95)-1].
 */
export function slaSeries(range: DateRange, samples: { date: string; seconds: number }[]): SlaPoint[] {
  const byDate = new Map<string, number[]>()
  for (const s of samples) {
    const list = byDate.get(s.date)
    if (list) list.push(s.seconds)
    else byDate.set(s.date, [s.seconds])
  }
  return eachDay(range).map((day) => {
    const date = dayKey(day)
    const values = (byDate.get(date) ?? []).slice().sort((a, b) => a - b)
    const n = values.length
    return {
      date,
      median_seconds: n ? values[Math.floor(n / 2)] : null,
      p95_seconds: n ? values[Math.ceil(n * 0.95) - 1] : null,
      count: n,
    }
  })
}

/**
 * Mean of the per-day medians, ignoring empty days — the "overall median"
 * KPI computed client-side in Reports/Inbox/Index.jsx.
 */
export function overallMedian(points: SlaPoint[]): number | null {
  const valid = points.filter((p) => p.median_seconds != null)
  if (valid.length === 0) return null
  return Math.round(valid.reduce((s, p) => s + (p.median_seconds as number), 0) / valid.length)
}

/**
 * MySQL offset literal (`+06:00`) for the server's local zone at `at`, used
 * with CONVERT_TZ so SQL buckets rows into the same local days `dayKey` names.
 * Prisma stores and binds DATETIME values as UTC.
 */
export function sqlTzOffset(at: Date = new Date()): string {
  const minutes = -at.getTimezoneOffset()
  const sign = minutes < 0 ? "-" : "+"
  const abs = Math.abs(minutes)
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`
}

/** Short + long labels for a `YYYY-MM-DD` key, for chart axes and tooltips. */
export function dayLabels(date: string): { label: string; title: string } {
  const d = parseDay(date) ?? new Date(date)
  return {
    label: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    title: d.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  }
}
