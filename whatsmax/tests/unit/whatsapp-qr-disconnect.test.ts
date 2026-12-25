import { describe, it, expect } from "vitest"
import {
  DisconnectCode,
  MAX_BACKOFF_MS,
  MAX_CONSECUTIVE_FAILURES,
  backoffMs,
  decideOnClose,
  disconnectMessage,
} from "@/modules/whatsapp-qr/services/disconnect"

/**
 * The highest-stakes table in the channel. Getting a row wrong means either a
 * reconnect loop against WhatsApp (itself a ban signal) or a number that sits
 * silently offline while the customer believes their inbox works.
 */
describe("decideOnClose", () => {
  it("restarts immediately on 515, which fires on every first link", () => {
    // Treating restartRequired as an error breaks the entire connect flow:
    // it arrives right after the QR is accepted, before the session is usable.
    const decision = decideOnClose(DisconnectCode.restartRequired, 0)
    expect(decision).toEqual({ action: "restart", delayMs: 0, reason: "restart_required" })
  })

  it("requires a relink and wipes credentials when logged out", () => {
    const decision = decideOnClose(DisconnectCode.loggedOut, 0)
    expect(decision).toMatchObject({ action: "relink", clearAuth: true, status: "logged_out" })
  })

  it("treats 403 as banned and KEEPS credentials for forensics", () => {
    const decision = decideOnClose(DisconnectCode.forbidden, 0)
    expect(decision).toMatchObject({ action: "relink", clearAuth: false, status: "banned" })
  })

  it("never reconnects when the connection was replaced", () => {
    // Reconnecting here starts a fight where each side kicks the other, forever.
    for (const code of [DisconnectCode.connectionReplaced, DisconnectCode.connectionReplacedAlt]) {
      const decision = decideOnClose(code, 0)
      expect(decision).toMatchObject({ action: "stop", reason: "connection_replaced" })
    }
  })

  it("clears credentials on a multidevice mismatch and a bad session", () => {
    expect(decideOnClose(DisconnectCode.multideviceMismatch, 0)).toMatchObject({
      action: "relink",
      clearAuth: true,
    })
    expect(decideOnClose(DisconnectCode.badSession, 0)).toMatchObject({
      action: "relink",
      clearAuth: true,
    })
  })

  it("reconnects with backoff on transient network codes", () => {
    for (const code of [DisconnectCode.timedOut, DisconnectCode.connectionClosed]) {
      const decision = decideOnClose(code, 2)
      expect(decision.action).toBe("reconnect")
      if (decision.action === "reconnect") expect(decision.delayMs).toBeGreaterThan(0)
    }
  })

  it("backs off harder for a server-side outage than a network blip", () => {
    const rng = () => 0.5 // no jitter
    const outage = decideOnClose(DisconnectCode.unavailableService, 0, rng)
    const blip = decideOnClose(DisconnectCode.timedOut, 0, rng)
    expect(outage.action).toBe("reconnect")
    expect(blip.action).toBe("reconnect")
    if (outage.action === "reconnect" && blip.action === "reconnect") {
      expect(outage.delayMs).toBeGreaterThan(blip.delayMs)
    }
  })

  it("reconnects on an unknown code until the failure budget runs out", () => {
    expect(decideOnClose(999, 0).action).toBe("reconnect")
    expect(decideOnClose(null, 0).action).toBe("reconnect")
    expect(decideOnClose(undefined, MAX_CONSECUTIVE_FAILURES).action).toBe("stop")
    expect(decideOnClose(999, MAX_CONSECUTIVE_FAILURES)).toMatchObject({
      action: "stop",
      reason: "too_many_failures",
    })
  })

  it("does not apply the failure budget to codes with an explicit verdict", () => {
    // A logged-out session is logged out no matter how many times it happened.
    expect(decideOnClose(DisconnectCode.loggedOut, 99).action).toBe("relink")
    expect(decideOnClose(DisconnectCode.restartRequired, 99).action).toBe("restart")
  })
})

describe("backoffMs", () => {
  it("grows exponentially and is capped", () => {
    const rng = () => 0.5 // neutral jitter
    expect(backoffMs(0, rng)).toBe(1000)
    expect(backoffMs(1, rng)).toBe(2000)
    expect(backoffMs(3, rng)).toBe(8000)
    expect(backoffMs(20, rng)).toBe(MAX_BACKOFF_MS)
  })

  it("jitters ±30% so many sessions do not retry in lockstep", () => {
    // Without jitter, a gateway restart makes every session reconnect in the
    // same millisecond, which is exactly what a bot farm looks like.
    const low = backoffMs(3, () => 0)
    const high = backoffMs(3, () => 1)
    expect(low).toBeLessThan(8000)
    expect(high).toBeGreaterThan(8000)
    expect(low).toBeGreaterThanOrEqual(500)
  })

  it("never returns a delay below the floor", () => {
    expect(backoffMs(0, () => 0)).toBeGreaterThanOrEqual(500)
    expect(backoffMs(-5, () => 0)).toBeGreaterThanOrEqual(500)
  })
})

describe("disconnectMessage", () => {
  it("tells the operator what to actually do", () => {
    expect(disconnectMessage("logged_out")).toMatch(/scan the qr again/i)
    expect(disconnectMessage("forbidden")).toMatch(/banned/i)
    expect(disconnectMessage("connection_replaced")).toMatch(/another device/i)
    expect(disconnectMessage("anything-else")).toMatch(/connection was lost/i)
  })
})
