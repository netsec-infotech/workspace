import { describe, it, expect } from "vitest"
import {
  tzLocalToUtcIso,
  utcToTzLocal,
  monthBoundsUtc,
  dayKeyInTz,
  currentMonthInTz,
} from "@/modules/social/tz"
import { needsReconnect } from "@/modules/social/services/social-service"
import { aiPlanSchema } from "@/modules/social/schemas"

describe("social timezone helpers (Utils/datetime.js port)", () => {
  it("converts a wall-clock value in a zone to UTC", () => {
    expect(tzLocalToUtcIso("2026-05-04T15:30", "Asia/Dhaka")).toBe("2026-05-04T09:30:00.000Z")
    expect(tzLocalToUtcIso("2026-01-15T09:00", "America/New_York")).toBe("2026-01-15T14:00:00.000Z")
    // DST: New York is UTC-4 in July.
    expect(tzLocalToUtcIso("2026-07-15T09:00", "America/New_York")).toBe("2026-07-15T13:00:00.000Z")
    expect(tzLocalToUtcIso("", "UTC")).toBeNull()
    expect(tzLocalToUtcIso("garbage", "UTC")).toBeNull()
  })

  it("round-trips through utcToTzLocal", () => {
    expect(utcToTzLocal("2026-05-04T09:30:00Z", "Asia/Dhaka")).toBe("2026-05-04T15:30")
    expect(utcToTzLocal("2026-05-04T23:30:00Z", "Asia/Tokyo")).toBe("2026-05-05T08:30")
    expect(utcToTzLocal(null, "UTC")).toBe("")
  })

  it("buckets a post into the user's calendar day, not the browser's", () => {
    expect(dayKeyInTz("2026-05-04T22:30:00Z", "Asia/Dhaka")).toBe("2026-05-05")
    expect(dayKeyInTz("2026-05-04T22:30:00Z", "UTC")).toBe("2026-05-04")
  })

  it("builds month bounds in the user's zone (SocialPostController@calendar)", () => {
    const { start, end } = monthBoundsUtc("2026-05", "Asia/Dhaka")
    expect(start.toISOString()).toBe("2026-04-30T18:00:00.000Z")
    expect(end.toISOString()).toBe("2026-05-31T17:59:59.000Z")
    const utc = monthBoundsUtc("2026-02", "UTC")
    expect(utc.start.toISOString()).toBe("2026-02-01T00:00:00.000Z")
    expect(utc.end.toISOString()).toBe("2026-02-28T23:59:59.000Z")
  })

  it("falls back to UTC for an unknown zone", () => {
    expect(tzLocalToUtcIso("2026-05-04T15:30", "Mars/Olympus")).toBe("2026-05-04T15:30:00.000Z")
    expect(currentMonthInTz("UTC", new Date("2026-12-31T23:59:00Z"))).toBe("2026-12")
    expect(currentMonthInTz("Pacific/Auckland", new Date("2026-12-31T23:59:00Z"))).toBe("2027-01")
  })
})

describe("needsReconnect (SocialAccount::getNeedsReconnectAttribute)", () => {
  const now = new Date("2026-09-18T10:00:00Z")
  const past = new Date("2026-09-18T09:00:00Z")
  const future = new Date("2026-09-18T11:00:00Z")
  it("inactive accounts always need a reconnect", () => {
    expect(needsReconnect({ active: false, token_expires_at: future, has_refresh_token: true }, now)).toBe(true)
  })
  it("expired without a refresh token needs a reconnect", () => {
    expect(needsReconnect({ active: true, token_expires_at: past, has_refresh_token: false }, now)).toBe(true)
  })
  it("expired WITH a refresh token renews automatically", () => {
    expect(needsReconnect({ active: true, token_expires_at: past, has_refresh_token: true }, now)).toBe(false)
  })
  it("no expiry / not yet expired is fine", () => {
    expect(needsReconnect({ active: true, token_expires_at: null, has_refresh_token: false }, now)).toBe(false)
    expect(needsReconnect({ active: true, token_expires_at: future, has_refresh_token: false }, now)).toBe(false)
  })
})

describe("aiPlanSchema date rules (after_or_equal:today, after:start_date)", () => {
  const base = { topic: "Launch", target_accounts: [1] }
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

  it("accepts today → later", () => {
    expect(aiPlanSchema.safeParse({ ...base, start_date: day(0), end_date: day(7) }).success).toBe(true)
  })
  it("rejects a start date in the past", () => {
    const r = aiPlanSchema.safeParse({ ...base, start_date: day(-3), end_date: day(7) })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/start_date/)
  })
  it("rejects an end date on or before the start date", () => {
    expect(aiPlanSchema.safeParse({ ...base, start_date: day(2), end_date: day(2) }).success).toBe(false)
    expect(aiPlanSchema.safeParse({ ...base, start_date: day(2), end_date: day(1) }).success).toBe(false)
  })
  it("rejects garbage dates", () => {
    expect(aiPlanSchema.safeParse({ ...base, start_date: "soon", end_date: day(7) }).success).toBe(false)
  })
})
