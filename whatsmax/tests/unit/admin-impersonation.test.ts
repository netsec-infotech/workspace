import { describe, it, expect } from "vitest"
import {
  ADMIN_RETURN_PREFIX,
  IMPERSONATION_MAX_AGE_SEC,
  IMPERSONATION_TOKEN_TTL_MS,
  decodeImpersonation,
  encodeImpersonation,
  markerMatchesSession,
  type ImpersonationMarker,
} from "@/lib/impersonation"

/**
 * The impersonation marker replaces Laravel's `impersonator_admin_id` session
 * keys. It must round-trip through the encrypted cookie, expire, and only be
 * honoured by the exact web session the admin's one-time token created.
 */

const now = Date.now()
const marker: ImpersonationMarker = {
  admin_id: 7,
  admin_name: "Root",
  client_id: 42,
  client_name: "Acme",
  user_id: 99,
  at: now,
}

describe("impersonation marker", () => {
  it("round-trips through the encrypted cookie value", () => {
    const encoded = encodeImpersonation(marker)
    expect(encoded).not.toContain("Acme")
    expect(decodeImpersonation(encoded)).toEqual(marker)
  })

  it("rejects garbage, tampered and missing values", () => {
    expect(decodeImpersonation(undefined)).toBeNull()
    expect(decodeImpersonation("")).toBeNull()
    expect(decodeImpersonation("not-a-cookie")).toBeNull()
    const encoded = encodeImpersonation(marker)
    expect(decodeImpersonation(encoded.slice(0, -4) + "AAAA")).toBeNull()
  })

  it("expires after the maximum age", () => {
    const old = encodeImpersonation({ ...marker, at: now - IMPERSONATION_MAX_AGE_SEC * 1000 - 1000 })
    expect(decodeImpersonation(old)).toBeNull()
  })

  it("matches only the session minted from its token", () => {
    // The impersonated login lands shortly after the marker was issued.
    expect(markerMatchesSession(marker, { uid: 99, loginAt: now + 1500 })).toBe(true)
    // Another user on the same browser.
    expect(markerMatchesSession(marker, { uid: 100, loginAt: now + 1500 })).toBe(false)
    // Same user, but a fresh password login long after the hand-off window.
    expect(markerMatchesSession(marker, { uid: 99, loginAt: now + IMPERSONATION_TOKEN_TTL_MS + 60_000 })).toBe(false)
    // A session that predates the marker cannot have come from its token.
    expect(markerMatchesSession(marker, { uid: 99, loginAt: now - 60_000 })).toBe(false)
    expect(markerMatchesSession(null, { uid: 99, loginAt: now })).toBe(false)
  })

  it("uses a return-token address that can never be a real user email", () => {
    expect(`${ADMIN_RETURN_PREFIX}7`).not.toMatch(/@/)
  })
})
