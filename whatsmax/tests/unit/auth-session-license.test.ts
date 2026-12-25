import { describe, it, expect } from "vitest"
import { isBeforeCutoff } from "@/app/api/auth/session-registry"
import { cacheFresh, cacheWindowMs } from "@/modules/license/license-manager"

/**
 * Pure halves of session revocation and license verification caching.
 */
describe("session revocation cut-off (logoutOtherDevices)", () => {
  const cutoff = JSON.stringify({ ts: 1_000_000, keep: "keep-me" })

  it("revokes sessions signed in before the cut-off, except the kept one", () => {
    expect(isBeforeCutoff(cutoff, "other", 999_999)).toBe(true)
    expect(isBeforeCutoff(cutoff, "keep-me", 999_999)).toBe(false)
    expect(isBeforeCutoff(cutoff, "other", 1_000_001)).toBe(false)
  })

  it("treats legacy JWTs without a session id as pre-cut-off", () => {
    expect(isBeforeCutoff(cutoff, null, undefined)).toBe(true)
    expect(isBeforeCutoff(cutoff, undefined, 0)).toBe(true)
  })

  it("never revokes when there is no (or a malformed) cut-off", () => {
    expect(isBeforeCutoff(null, "x", 0)).toBe(false)
    expect(isBeforeCutoff("", "x", 0)).toBe(false)
    expect(isBeforeCutoff("{not json", "x", 0)).toBe(false)
    expect(isBeforeCutoff(JSON.stringify({ keep: "x" }), "y", 0)).toBe(false)
  })
})

describe("license verify cache (LicenseManager cacheHours + grace)", () => {
  it("trusts a verdict only until its expiry", () => {
    const now = 5_000_000
    expect(cacheFresh(now + 1, now)).toBe(true)
    expect(cacheFresh(now, now)).toBe(false)
    expect(cacheFresh(new Date(now + 60_000).toISOString(), now)).toBe(true)
    expect(cacheFresh(new Date(now - 60_000).toISOString(), now)).toBe(false)
    expect(cacheFresh(null, now)).toBe(false)
    expect(cacheFresh("garbage", now)).toBe(false)
  })

  it("caps the outage grace window at 6 hours", () => {
    const hour = 60 * 60 * 1000
    expect(cacheWindowMs("valid", 12)).toBe(12 * hour)
    expect(cacheWindowMs("grace", 12)).toBe(6 * hour)
    expect(cacheWindowMs("grace", 2)).toBe(2 * hour)
  })
})
