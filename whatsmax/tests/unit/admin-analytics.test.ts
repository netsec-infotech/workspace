import { describe, it, expect } from "vitest"
import {
  dayKey,
  fillDateSeries,
  isoWeekKey,
  pctDelta,
  subscriptionMonthlyCents,
  sumMrr,
  wholeMonthsBetween,
} from "@/modules/analytics/admin-analytics"
import { fromCents, usd } from "@/components/admin/dashboard/format"

/**
 * Pure halves of the admin dashboard port (Laravel `Admin\DashboardController`
 * + the admin section of `AnalyticsService`). These decide the headline MRR and
 * every delta on the page, and none of it is visible in a type check.
 */

/** Local-time date builder — the helpers bucket by the local calendar. */
const at = (iso: string) => new Date(iso)

const plan = (monthly: number | null, yearly: number | null, price = 0) => ({
  price_cents: price,
  monthly_price_cents: monthly,
  yearly_price_cents: yearly,
})

describe("admin-analytics/pctDelta", () => {
  it("returns null when neither period has anything", () => {
    expect(pctDelta(0, 0)).toBeNull()
  })

  it("returns 100 when there is growth from an empty baseline", () => {
    expect(pctDelta(7, 0)).toBe(100)
  })

  it("treats a negative baseline like an empty one", () => {
    expect(pctDelta(5, -3)).toBe(100)
    expect(pctDelta(0, -3)).toBeNull()
  })

  it("rounds to one decimal", () => {
    expect(pctDelta(4, 3)).toBe(33.3)
    expect(pctDelta(2, 3)).toBe(-33.3)
    expect(pctDelta(150, 100)).toBe(50)
  })

  it("reports a full loss as -100", () => {
    expect(pctDelta(0, 12)).toBe(-100)
  })
})

describe("admin-analytics/wholeMonthsBetween", () => {
  it("counts complete months only", () => {
    expect(wholeMonthsBetween(at("2026-01-15T10:00:00"), at("2026-02-15T10:00:00"))).toBe(1)
    expect(wholeMonthsBetween(at("2026-01-15T10:00:00"), at("2026-02-14T10:00:00"))).toBe(0)
  })

  it("reaches 12 exactly on the anniversary", () => {
    expect(wholeMonthsBetween(at("2025-03-10T00:00:00"), at("2026-03-10T00:00:00"))).toBe(12)
    expect(wholeMonthsBetween(at("2025-03-10T00:00:00"), at("2026-03-09T23:59:59"))).toBe(11)
  })

  it("does not count an overflowed short month", () => {
    expect(wholeMonthsBetween(at("2026-01-31T00:00:00"), at("2026-02-28T00:00:00"))).toBe(0)
  })

  it("is negative when the end precedes the start", () => {
    expect(wholeMonthsBetween(at("2026-06-01T00:00:00"), at("2026-03-01T00:00:00"))).toBe(-3)
  })
})

describe("admin-analytics/subscriptionMonthlyCents", () => {
  const starts = at("2026-01-01T00:00:00")

  it("uses the monthly price for a monthly term", () => {
    const sub = { starts_at: starts, renews_at: at("2026-02-01T00:00:00"), plan: plan(2900, 29000) }
    expect(subscriptionMonthlyCents(sub)).toBe(2900)
  })

  it("normalises a yearly term to yearly / 12, truncated", () => {
    const sub = { starts_at: starts, renews_at: at("2027-01-01T00:00:00"), plan: plan(2900, 29000) }
    // 29000 / 12 = 2416.67 → PHP's (int) cast truncates.
    expect(subscriptionMonthlyCents(sub)).toBe(2416)
  })

  it("falls back to price_cents when the cycle prices are unset", () => {
    const monthly = { starts_at: starts, renews_at: null, plan: plan(null, null, 1500) }
    const yearly = {
      starts_at: starts,
      renews_at: at("2027-01-01T00:00:00"),
      plan: plan(null, null, 1200),
    }
    expect(subscriptionMonthlyCents(monthly)).toBe(1500)
    expect(subscriptionMonthlyCents(yearly)).toBe(100)
  })

  it("keeps a zero monthly price rather than falling through to price_cents", () => {
    const sub = { starts_at: starts, renews_at: null, plan: plan(0, null, 999) }
    expect(subscriptionMonthlyCents(sub)).toBe(0)
  })

  it("uses the monthly price when either date is missing", () => {
    expect(
      subscriptionMonthlyCents({ starts_at: null, renews_at: at("2030-01-01"), plan: plan(500, 5000) })
    ).toBe(500)
    expect(
      subscriptionMonthlyCents({ starts_at: starts, renews_at: null, plan: plan(500, 5000) })
    ).toBe(500)
  })

  it("counts nothing for a subscription without a plan", () => {
    expect(subscriptionMonthlyCents({ starts_at: starts, renews_at: null, plan: null })).toBe(0)
  })
})

describe("admin-analytics/sumMrr", () => {
  it("sums in currency units", () => {
    const starts = at("2026-01-01T00:00:00")
    const subs = [
      { starts_at: starts, renews_at: at("2026-02-01T00:00:00"), plan: plan(2900, 29000) },
      { starts_at: starts, renews_at: at("2027-01-01T00:00:00"), plan: plan(2900, 29000) },
    ]
    expect(sumMrr(subs)).toBeCloseTo(29 + 24.16, 5)
    expect(sumMrr([])).toBe(0)
  })
})

describe("admin-analytics/fillDateSeries", () => {
  it("emits one row per day, inclusive at both ends, oldest first", () => {
    const rows = fillDateSeries(at("2026-03-01T15:30:00"), at("2026-03-04T02:00:00"), {}, [
      "clients",
    ] as const)
    expect(rows.map((r) => r.date)).toEqual([
      "2026-03-01",
      "2026-03-02",
      "2026-03-03",
      "2026-03-04",
    ])
  })

  it("zero-fills missing days and missing keys, and truncates to integers", () => {
    const rows = fillDateSeries(
      at("2026-03-01T00:00:00"),
      at("2026-03-03T23:59:59"),
      { "2026-03-02": { whatsapp: 4.9 }, "2026-03-03": { sms: 2 } },
      ["whatsapp", "sms"]
    )
    expect(rows).toEqual([
      { date: "2026-03-01", whatsapp: 0, sms: 0 },
      { date: "2026-03-02", whatsapp: 4, sms: 0 },
      { date: "2026-03-03", whatsapp: 0, sms: 2 },
    ])
  })

  it("crosses month and year boundaries", () => {
    const rows = fillDateSeries(at("2025-12-30T00:00:00"), at("2026-01-02T00:00:00"), {}, [])
    expect(rows.map((r) => r.date)).toEqual([
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ])
  })

  it("returns a single row for a same-day range and none for an inverted one", () => {
    const day = at("2026-05-05T12:00:00")
    expect(fillDateSeries(day, day, { "2026-05-05": { revenue: 100 } }, ["revenue"] as const)).toEqual([
      { date: "2026-05-05", revenue: 100 },
    ])
    expect(fillDateSeries(at("2026-05-06T00:00:00"), day, {}, ["revenue"] as const)).toEqual([])
  })

  it("ignores rows outside the requested window", () => {
    const rows = fillDateSeries(
      at("2026-05-05T00:00:00"),
      at("2026-05-05T00:00:00"),
      { "2026-05-04": { revenue: 9 } },
      ["revenue"] as const
    )
    expect(rows).toEqual([{ date: "2026-05-05", revenue: 0 }])
  })
})

describe("admin-analytics/day and week keys", () => {
  it("builds the day key from local calendar parts", () => {
    expect(dayKey(at("2026-03-05T23:59:00"))).toBe("2026-03-05")
    expect(dayKey(at("2026-11-09T00:00:00"))).toBe("2026-11-09")
  })

  it("follows ISO-8601 week numbering across new year", () => {
    expect(isoWeekKey(at("2026-09-18T12:00:00"))).toBe("2026-38")
    // 1 Jan 2027 is a Friday: still week 53 of ISO year 2026.
    expect(isoWeekKey(at("2027-01-01T12:00:00"))).toBe("2026-53")
    // 29 Dec 2025 is a Monday: already week 1 of ISO year 2026.
    expect(isoWeekKey(at("2025-12-29T12:00:00"))).toBe("2026-01")
  })
})

describe("admin dashboard money formatting", () => {
  it("compacts like Laravel's usd()", () => {
    expect(usd(12.5)).toBe("$12.50")
    expect(usd(999.994)).toBe("$999.99")
    expect(usd(1500)).toBe("$1.5K")
    expect(usd(2_340_000)).toBe("$2.3M")
    expect(usd(null)).toBe("$0.00")
  })

  it("converts cents before formatting", () => {
    expect(fromCents(123456)).toBe("$1.2K")
    expect(fromCents(250)).toBe("$2.50")
    expect(fromCents(undefined)).toBe("$0.00")
  })
})
