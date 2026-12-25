import { describe, it, expect } from "vitest"
import {
  countDays,
  dayKey,
  eachDay,
  fillDateSeries,
  overallMedian,
  parseDay,
  pctDelta,
  presetRange,
  previousRange,
  rangeToParams,
  resolveRange,
  slaSeries,
  sqlTzOffset,
  MAX_RANGE_DAYS,
} from "@/modules/analytics/client-range"

/**
 * Range and series maths behind every report and the dashboard deltas — the
 * pure half of AnalyticsService / DashboardController. Off-by-one here means
 * a chart missing its last column or a delta that says +100% for no reason.
 */

const at = (iso: string) => new Date(iso)

describe("analytics/client-range: parsing", () => {
  it("parses YYYY-MM-DD as a local calendar day", () => {
    const d = parseDay("2026-03-05")!
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 5])
    expect(d.getHours()).toBe(0)
  })

  it("rejects overflowing and garbage dates", () => {
    expect(parseDay("2026-02-31")).toBeNull()
    expect(parseDay("not-a-date")).toBeNull()
    expect(parseDay("")).toBeNull()
    expect(parseDay(undefined)).toBeNull()
  })

  it("defaults to the last 30 days inclusive of today", () => {
    const now = at("2026-09-18T15:30:00")
    const range = resolveRange({}, now)
    expect(rangeToParams(range)).toEqual({ from: "2026-08-20", to: "2026-09-18" })
    expect(countDays(range)).toBe(30)
    expect(range.from.getHours()).toBe(0)
    expect(range.to.getHours()).toBe(23)
    expect(range.to.getMilliseconds()).toBe(999)
  })

  it("honours explicit from/to and swaps a reversed pair", () => {
    const range = resolveRange({ from: "2026-09-10", to: "2026-09-01" })
    expect(rangeToParams(range)).toEqual({ from: "2026-09-01", to: "2026-09-10" })
  })

  it("caps an absurd span instead of building a 2000-year series", () => {
    const range = resolveRange({ from: "0001-01-01", to: "2026-09-18" })
    expect(countDays(range)).toBe(MAX_RANGE_DAYS)
    expect(rangeToParams(range).to).toBe("2026-09-18")
    expect(eachDay(range)).toHaveLength(MAX_RANGE_DAYS)
  })

  it("falls back to the default for one invalid bound only", () => {
    const now = at("2026-09-18T12:00:00")
    const range = resolveRange({ from: "junk", to: "2026-09-10" }, now)
    expect(rangeToParams(range)).toEqual({ from: "2026-08-20", to: "2026-09-10" })
  })
})

describe("analytics/client-range: windows", () => {
  it("presetRange(7) covers today and the six days before", () => {
    const range = presetRange(7, at("2026-09-18T09:00:00"))
    expect(rangeToParams(range)).toEqual({ from: "2026-09-12", to: "2026-09-18" })
  })

  it("previousRange is the equally long window ending the day before", () => {
    const range = presetRange(30, at("2026-09-18T09:00:00"))
    const prev = previousRange(range)
    expect(rangeToParams(prev)).toEqual({ from: "2026-07-21", to: "2026-08-19" })
    expect(countDays(prev)).toBe(30)
    expect(prev.to.getTime()).toBeLessThan(range.from.getTime())
  })

  it("eachDay walks month boundaries without gaps or repeats", () => {
    const days = eachDay(resolveRange({ from: "2026-02-27", to: "2026-03-02" })).map(dayKey)
    expect(days).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"])
  })

  it("sqlTzOffset renders the local zone as a MySQL offset literal", () => {
    expect(sqlTzOffset(at("2026-09-18T12:00:00"))).toMatch(/^[+-]\d{2}:\d{2}$/)
  })
})

describe("analytics/client-range: series", () => {
  it("fills missing days with zeros for every key, in order", () => {
    const range = resolveRange({ from: "2026-09-01", to: "2026-09-03" })
    const series = fillDateSeries(
      range,
      { "2026-09-02": { prompt: 5, completion: 2 }, "2026-09-09": { prompt: 99 } },
      ["prompt", "completion"] as const
    )
    expect(series).toEqual([
      { date: "2026-09-01", prompt: 0, completion: 0 },
      { date: "2026-09-02", prompt: 5, completion: 2 },
      { date: "2026-09-03", prompt: 0, completion: 0 },
    ])
  })

  it("coerces bigint/decimal-ish values to numbers", () => {
    const range = resolveRange({ from: "2026-09-01", to: "2026-09-01" })
    const [row] = fillDateSeries(range, { "2026-09-01": { n: "7" as unknown as number } }, ["n"] as const)
    expect(row.n).toBe(7)
  })

  it("slaSeries uses Laravel's median/p95 index choice and nulls for empty days", () => {
    const range = resolveRange({ from: "2026-09-01", to: "2026-09-02" })
    const points = slaSeries(range, [
      { date: "2026-09-01", seconds: 30 },
      { date: "2026-09-01", seconds: 10 },
      { date: "2026-09-01", seconds: 20 },
      { date: "2026-09-01", seconds: 400 },
    ])
    // sorted: 10 20 30 400 → median = values[floor(4/2)] = 30, p95 = values[ceil(3.8)-1] = 400
    expect(points[0]).toEqual({ date: "2026-09-01", median_seconds: 30, p95_seconds: 400, count: 4 })
    expect(points[1]).toEqual({ date: "2026-09-02", median_seconds: null, p95_seconds: null, count: 0 })
  })

  it("overallMedian averages only the days that have samples", () => {
    expect(
      overallMedian([
        { date: "a", median_seconds: 10, p95_seconds: 10, count: 1 },
        { date: "b", median_seconds: null, p95_seconds: null, count: 0 },
        { date: "c", median_seconds: 20, p95_seconds: 20, count: 3 },
      ])
    ).toBe(15)
    expect(overallMedian([])).toBeNull()
  })
})

describe("analytics/client-range: pctDelta (DashboardController::pctDelta)", () => {
  it("returns null with no baseline and nothing new", () => {
    expect(pctDelta(0, 0)).toBeNull()
  })
  it("returns +100 when the baseline is empty but the period is not", () => {
    expect(pctDelta(5, 0)).toBe(100)
  })
  it("rounds to one decimal", () => {
    expect(pctDelta(110, 100)).toBe(10)
    expect(pctDelta(50, 100)).toBe(-50)
    expect(pctDelta(1, 3)).toBe(-66.7)
  })
})
