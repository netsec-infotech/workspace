import { describe, it, expect } from "vitest"
import {
  allTimezones,
  formatDateTz,
  formatInTz,
  formatTimeTz,
  isValidTimezone,
  resolveTimezone,
  timezoneOffsetLabel,
} from "@/lib/format-tz"

/**
 * Port of resources/js/Utils/datetime.js formatInTz/formatDateTz/formatTimeTz
 * plus the server-side `timezone:all` validation rule.
 */
describe("format-tz", () => {
  it("validates IANA zones like Laravel's timezone:all", () => {
    expect(isValidTimezone("Asia/Dhaka")).toBe(true)
    expect(isValidTimezone("UTC")).toBe(true)
    expect(isValidTimezone("Mars/Olympus")).toBe(false)
    expect(isValidTimezone("")).toBe(false)
    expect(isValidTimezone(null)).toBe(false)
    expect(isValidTimezone(42)).toBe(false)
  })

  it("falls back to UTC for an invalid zone", () => {
    expect(resolveTimezone("Nowhere/Land")).toBe("UTC")
    expect(resolveTimezone("Europe/Paris")).toBe("Europe/Paris")
    expect(resolveTimezone(undefined, "Asia/Dhaka")).toBe("Asia/Dhaka")
  })

  it("formats a UTC instant in the requested zone", () => {
    // 09:30Z is 15:30 in Dhaka (UTC+6) and 05:30 in New York (EDT, UTC-4).
    const iso = "2026-05-04T09:30:00Z"
    expect(formatInTz(iso, "Asia/Dhaka")).toMatch(/May 4, 2026, 3:30 PM/)
    expect(formatInTz(iso, "America/New_York")).toMatch(/May 4, 2026, 5:30 AM/)
    expect(formatTimeTz(iso, "Asia/Dhaka")).toMatch(/03:30 PM/)
    expect(formatDateTz("2026-05-04T23:30:00Z", "Asia/Dhaka")).toBe("May 5, 2026")
  })

  it("returns an empty string for missing or invalid dates", () => {
    expect(formatInTz(null, "UTC")).toBe("")
    expect(formatInTz("not a date", "UTC")).toBe("")
    expect(formatDateTz(undefined, "UTC")).toBe("")
  })

  it("survives an invalid zone by formatting in UTC", () => {
    expect(formatInTz("2026-05-04T09:30:00Z", "Bogus/Zone")).toMatch(/9:30 AM/)
  })

  it("lists the full IANA catalogue with UTC included", () => {
    const zones = allTimezones()
    expect(zones.length).toBeGreaterThan(100)
    expect(zones).toContain("UTC")
    expect(zones).toContain("Asia/Dhaka")
  })

  it("labels a zone with its GMT offset", () => {
    expect(timezoneOffsetLabel("Asia/Dhaka")).toBe("GMT+6")
    expect(timezoneOffsetLabel("UTC")).toMatch(/^(GMT(\+0)?|UTC)$/)
    expect(timezoneOffsetLabel("Bogus/Zone")).toBe("")
  })
})
