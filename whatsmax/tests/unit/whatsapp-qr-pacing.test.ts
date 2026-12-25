import { describe, it, expect } from "vitest"
import {
  dayKey,
  effectiveDailyCap,
  interactiveDelayMs,
  isQuietHour,
  localHour,
  msUntilQuietHoursEnd,
  nextDelayMs,
  resolvePacing,
  typingDurationMs,
  warmupDay,
} from "@/modules/whatsapp-qr/services/pacing"

const at = (iso: string) => new Date(iso)
const start = at("2026-01-01T00:00:00Z")

function policy(overrides: Record<string, unknown> = {}) {
  return resolvePacing(overrides, start)
}

describe("resolvePacing", () => {
  it("fills defaults and tolerates junk", () => {
    const p = resolvePacing(null)
    expect(p.dailyCap).toBe(500)
    expect(p.warmupDays).toBe(14)
    expect(p.typingSimulation).toBe(true)

    const junk = resolvePacing({ dailyCap: "not-a-number", warmupDays: {} })
    expect(junk.dailyCap).toBe(500)
    expect(junk.warmupDays).toBe(14)
  })

  it("never lets maxDelay fall below minDelay", () => {
    // A negative span would make nextDelayMs return something before the floor.
    const p = resolvePacing({ minDelayMs: 10_000, maxDelayMs: 1_000 })
    expect(p.maxDelayMs).toBeGreaterThanOrEqual(p.minDelayMs)
  })

  it("accepts an explicit null for quiet hours", () => {
    expect(resolvePacing({ quietHours: null }).quietHours).toBeNull()
    // A zero-width window would either pause forever or never.
    expect(resolvePacing({ quietHours: [8, 8] }).quietHours).toBeNull()
    expect(resolvePacing({ quietHours: [22, 8] }).quietHours).toEqual([22, 8])
  })
})

describe("warmup ramp", () => {
  it("counts days from the first connection, 1-based", () => {
    const p = policy()
    expect(warmupDay(p, at("2026-01-01T06:00:00Z"))).toBe(1)
    expect(warmupDay(p, at("2026-01-02T00:00:00Z"))).toBe(2)
    expect(warmupDay(p, at("2026-01-15T00:00:00Z"))).toBe(15)
  })

  it("starts low, ends at the full cap, and never exceeds it", () => {
    const p = policy()
    expect(effectiveDailyCap(p, at("2026-01-01T12:00:00Z"))).toBe(30)
    expect(effectiveDailyCap(p, at("2026-01-14T12:00:00Z"))).toBe(500)
    expect(effectiveDailyCap(p, at("2026-06-01T12:00:00Z"))).toBe(500)
  })

  it("increases monotonically across the ramp", () => {
    const p = policy()
    let previous = 0
    for (let day = 1; day <= 14; day++) {
      const cap = effectiveDailyCap(p, at(`2026-01-${String(day).padStart(2, "0")}T12:00:00Z`))
      expect(cap).toBeGreaterThanOrEqual(previous)
      expect(cap).toBeLessThanOrEqual(500)
      previous = cap
    }
  })

  it("skips the ramp when warmup is disabled or already exceeded", () => {
    expect(effectiveDailyCap(policy({ warmupDays: 0 }), at("2026-01-01T00:00:00Z"))).toBe(500)
    expect(effectiveDailyCap(policy({ warmupDay1Cap: 900 }), at("2026-01-01T00:00:00Z"))).toBe(500)
  })

  it("treats an account with no recorded first connection as warmed up", () => {
    const p = resolvePacing({}, null)
    expect(effectiveDailyCap(p, new Date())).toBe(500)
  })
})

describe("delays", () => {
  it("keeps campaign delays inside the configured bounds", () => {
    const p = policy()
    expect(nextDelayMs(p, () => 0)).toBe(8000)
    expect(nextDelayMs(p, () => 0.999999)).toBeLessThanOrEqual(25_000)
    expect(nextDelayMs(p, () => 0.5)).toBeGreaterThan(8000)
  })

  it("keeps interactive delays short — a human is waiting", () => {
    expect(interactiveDelayMs(() => 0)).toBe(300)
    expect(interactiveDelayMs(() => 0.999999)).toBeLessThanOrEqual(1200)
  })

  it("scales typing time to the message and clamps it", () => {
    expect(typingDurationMs("hi", () => 0.5)).toBe(800)
    expect(typingDurationMs("x".repeat(5000), () => 0.5)).toBe(4000)
    expect(typingDurationMs(null, () => 0.5)).toBe(800)
  })

  it("tolerates a broken rng without producing NaN", () => {
    const p = policy()
    expect(Number.isFinite(nextDelayMs(p, () => NaN))).toBe(true)
    expect(Number.isFinite(nextDelayMs(p, () => -5))).toBe(true)
  })
})

describe("quiet hours", () => {
  const p = policy({ quietHours: [22, 8] })

  it("handles a window that wraps midnight", () => {
    expect(isQuietHour(p, at("2026-03-01T23:00:00Z"), "UTC")).toBe(true)
    expect(isQuietHour(p, at("2026-03-01T03:00:00Z"), "UTC")).toBe(true)
    expect(isQuietHour(p, at("2026-03-01T12:00:00Z"), "UTC")).toBe(false)
    expect(isQuietHour(p, at("2026-03-01T08:00:00Z"), "UTC")).toBe(false)
  })

  it("handles a same-day window", () => {
    const daytime = policy({ quietHours: [9, 17] })
    expect(isQuietHour(daytime, at("2026-03-01T12:00:00Z"), "UTC")).toBe(true)
    expect(isQuietHour(daytime, at("2026-03-01T20:00:00Z"), "UTC")).toBe(false)
  })

  it("uses wall-clock time in the account timezone, so DST is automatic", () => {
    // 2026-03-08 is the US DST switch. 07:00 UTC is 02:00 EST before the jump
    // and 03:00 EDT after it — offset arithmetic would get this wrong.
    const beforeDst = localHour(at("2026-03-01T07:00:00Z"), "America/New_York")
    const afterDst = localHour(at("2026-03-15T07:00:00Z"), "America/New_York")
    expect(beforeDst).toBe(2)
    expect(afterDst).toBe(3)
  })

  it("falls back to UTC for an invalid timezone rather than throwing", () => {
    expect(() => localHour(new Date(), "Not/AZone")).not.toThrow()
  })

  it("reports no quiet hours when disabled", () => {
    expect(isQuietHour(policy({ quietHours: null }), at("2026-03-01T23:00:00Z"), "UTC")).toBe(false)
  })

  it("returns a positive resume delay only while paused", () => {
    expect(msUntilQuietHoursEnd(p, at("2026-03-01T12:00:00Z"), "UTC")).toBe(0)
    const delay = msUntilQuietHoursEnd(p, at("2026-03-01T23:00:00Z"), "UTC")
    expect(delay).toBeGreaterThan(0)
    expect(delay).toBeLessThanOrEqual(10 * 3_600_000)
  })
})

describe("dayKey", () => {
  it("is the local calendar day, not the UTC one", () => {
    // 2026-03-02T02:00Z is still 2026-03-01 in New York; a cap keyed on UTC
    // would roll over in the middle of the customer's evening.
    expect(dayKey(at("2026-03-02T02:00:00Z"), "UTC")).toBe("20260302")
    expect(dayKey(at("2026-03-02T02:00:00Z"), "America/New_York")).toBe("20260301")
  })

  it("falls back to a UTC key for an invalid timezone", () => {
    expect(dayKey(at("2026-03-02T02:00:00Z"), "Not/AZone")).toBe("20260302")
  })
})
