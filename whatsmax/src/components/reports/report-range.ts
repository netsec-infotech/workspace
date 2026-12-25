import { rangeToParams, resolveRange, type DateRange } from "@/modules/analytics/client-range"

export type ReportSearchParams = { from?: string; to?: string; page?: string; status?: string }

/**
 * Shared preamble of the four Reports\*ReportController@__invoke methods:
 * `?from=&to=` → [startOfDay, endOfDay], default last 30 days, plus the
 * `dateRange` prop the filter control and export links echo back.
 */
export function reportRange(params: ReportSearchParams): {
  range: DateRange
  dateRange: { from: string; to: string }
  /** `from=…&to=…` for export links. */
  query: string
} {
  const range = resolveRange(params)
  const dateRange = rangeToParams(range)
  return { range, dateRange, query: new URLSearchParams(dateRange).toString() }
}

/** Human "1 Sep – 30 Sep 2026" caption for a report header. */
export function describeRange(range: DateRange): string {
  const sameYear = range.from.getFullYear() === range.to.getFullYear()
  const from = range.from.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  })
  const to = range.to.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
  return `${from} – ${to}`
}
