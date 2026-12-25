import { describe, it, expect } from "vitest"
import { dateKey, fillDateSeries, rangeParams, ymd } from "@/app/api/v1/_lib/analytics-dates"
import { iso, eloquentDate } from "@/app/api/v1/_lib/resources"

/**
 * Regression for the analytics daily series: Prisma returns MySQL DATE()
 * values as JS Date objects, whose String() form never matched the
 * YYYY-MM-DD keys used to fill the series — every day read as zero.
 */
describe("dateKey()", () => {
  it("formats a Date (Prisma DATE column) as YYYY-MM-DD in UTC", () => {
    expect(dateKey(new Date("2026-09-18T00:00:00.000Z"))).toBe("2026-09-18")
    expect(dateKey(new Date("2026-09-18T23:59:59.000Z"))).toBe("2026-09-18")
  })

  it("accepts driver strings and DATE_FORMAT() output", () => {
    expect(dateKey("2026-09-18")).toBe("2026-09-18")
    expect(dateKey("2026-09-18 00:00:00")).toBe("2026-09-18")
    expect(dateKey("2026-09-18T00:00:00.000Z")).toBe("2026-09-18")
  })

  it("does not mistake Date's default string form for a key", () => {
    const d = new Date("2026-09-18T00:00:00.000Z")
    expect(String(d).slice(0, 10)).not.toBe("2026-09-18") // the old bug
    expect(dateKey(String(d))).toBe(ymd(d))
  })

  it("returns '' for unparseable / null values", () => {
    expect(dateKey(null)).toBe("")
    expect(dateKey(undefined)).toBe("")
    expect(dateKey("garbage")).toBe("")
    expect(dateKey(new Date("x"))).toBe("")
  })
})

describe("fillDateSeries()", () => {
  it("zero-fills every day in the range and merges keyed rows", () => {
    const from = new Date("2026-09-16T00:00:00Z")
    const to = new Date("2026-09-18T23:59:59Z")
    const byDate = { [dateKey(new Date("2026-09-17T00:00:00Z"))]: { whatsapp: 3 } }
    expect(fillDateSeries(from, to, byDate, ["whatsapp", "sms"])).toEqual([
      { date: "2026-09-16", whatsapp: 0, sms: 0 },
      { date: "2026-09-17", whatsapp: 3, sms: 0 },
      { date: "2026-09-18", whatsapp: 0, sms: 0 },
    ])
  })
})

describe("rangeParams()", () => {
  const now = new Date("2026-09-18T12:00:00Z")

  it("defaults to the last 30 days (UTC day bounds)", () => {
    const [from, to] = rangeParams(new URL("http://x/api/v1/analytics/messages"), now)
    expect(from.toISOString()).toBe("2026-08-20T00:00:00.000Z")
    expect(to.toISOString()).toBe("2026-09-18T23:59:59.999Z")
  })

  it("honours from/to and widens them to whole days", () => {
    const [from, to] = rangeParams(
      new URL("http://x/api/v1/analytics/messages?from=2026-09-01&to=2026-09-03"),
      now
    )
    expect(from.toISOString()).toBe("2026-09-01T00:00:00.000Z")
    expect(to.toISOString()).toBe("2026-09-03T23:59:59.999Z")
  })

  it("falls back on unparseable values instead of producing Invalid Date", () => {
    const [from, to] = rangeParams(new URL("http://x/a?from=abc&to=zzz"), now)
    expect(Number.isNaN(from.getTime())).toBe(false)
    expect(Number.isNaN(to.getTime())).toBe(false)
  })
})

describe("timestamp serialisation", () => {
  it("iso() matches Carbon::toIso8601String() (second precision, +00:00)", () => {
    expect(iso(new Date("2026-01-15T10:30:00.123Z"))).toBe("2026-01-15T10:30:00+00:00")
    expect(iso(null)).toBeNull()
    expect(iso("2026-01-15T10:30:00Z")).toBe("2026-01-15T10:30:00+00:00")
  })

  it("eloquentDate() matches Eloquent's default JSON date format", () => {
    expect(eloquentDate(new Date("2026-01-15T10:30:00.123Z"))).toBe("2026-01-15T10:30:00.123000Z")
    expect(eloquentDate(null)).toBeNull()
  })
})
