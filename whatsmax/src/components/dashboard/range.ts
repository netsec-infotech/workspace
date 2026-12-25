/**
 * Date-range presets shared by the dashboard page and its filter control.
 *
 * Kept out of `range-filter.tsx` on purpose: that module is `"use client"`, and
 * a server component calling a function exported from a client module is a
 * runtime error even though it type-checks.
 */

export const RANGE_OPTIONS = [7, 30, 90] as const

export type RangeDays = (typeof RANGE_OPTIONS)[number]

export const DEFAULT_RANGE: RangeDays = 30

/** Read `?range=` and fall back to the default rather than trusting the query. */
export function parseRange(value: string | undefined): RangeDays {
  const days = Number(value)
  return (RANGE_OPTIONS as readonly number[]).includes(days)
    ? (days as RangeDays)
    : DEFAULT_RANGE
}
