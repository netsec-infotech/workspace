import { describe, it, expect } from "vitest"
import {
  runRefreshSocialTokens,
  isPermanentRefreshFailure,
  refreshSocialTokens,
  REFRESH_WINDOW_MINUTES,
  type RefreshStore,
  type RefreshableAccount,
} from "@/scheduler/tasks/refresh-social-tokens"

/** Mirrors tests/Feature/Social/SocialTokenRefreshTest.php. */

function memoryStore(accounts: RefreshableAccount[]) {
  const saved: Record<number, { accessToken: string; refreshToken: string; expiresAt: Date | null }> = {}
  const deactivated: number[] = []
  let seenCutoff: Date | null = null
  const store: RefreshStore = {
    async dueAccounts(cutoff) {
      seenCutoff = cutoff
      return accounts
    },
    async saveTokens(id, tokens) {
      saved[id] = tokens
    },
    async deactivate(id) {
      deactivated.push(id)
    },
  }
  return { store, saved, deactivated, cutoff: () => seenCutoff }
}

describe("refresh-social-tokens schedule", () => {
  it("runs every 15 minutes with a 45-minute window", () => {
    expect(refreshSocialTokens.cron).toBe("*/15 * * * *")
    expect(REFRESH_WINDOW_MINUTES).toBe(45)
  })

  it("asks the store for tokens expiring within the window", async () => {
    const now = new Date("2026-09-18T10:00:00Z")
    const m = memoryStore([])
    await runRefreshSocialTokens({ store: m.store, now: () => now, refresh: async () => ({ access_token: "x" }) })
    expect(m.cutoff()!.toISOString()).toBe("2026-09-18T10:45:00.000Z")
  })
})

describe("runRefreshSocialTokens", () => {
  it("stores the refreshed tokens and the new expiry", async () => {
    const now = new Date("2026-09-18T10:00:00Z")
    const m = memoryStore([{ id: 1, network: "twitter", refreshToken: "rt-1" }])
    const out = await runRefreshSocialTokens({
      store: m.store,
      now: () => now,
      refresh: async (network, rt) => {
        expect(network).toBe("twitter")
        expect(rt).toBe("rt-1")
        return { access_token: "at-new", refresh_token: "rt-new", expires_in: 7200 }
      },
    })
    expect(out.refreshed).toEqual([1])
    expect(m.saved[1]).toEqual({
      accessToken: "at-new",
      refreshToken: "rt-new",
      expiresAt: new Date("2026-09-18T12:00:00Z"),
    })
    expect(m.deactivated).toEqual([])
  })

  it("keeps the old refresh token when the provider does not rotate it", async () => {
    const m = memoryStore([{ id: 2, network: "youtube", refreshToken: "rt-keep" }])
    await runRefreshSocialTokens({
      store: m.store,
      refresh: async () => ({ access_token: "at", expires_in: 3600 }),
    })
    expect(m.saved[2].refreshToken).toBe("rt-keep")
  })

  it("deactivates the account only on a permanent OAuth error", async () => {
    const m = memoryStore([{ id: 3, network: "twitter", refreshToken: "dead" }])
    const out = await runRefreshSocialTokens({
      store: m.store,
      refresh: async () => {
        throw new Error('Twitter token refresh failed: {"error":"invalid_grant"}')
      },
    })
    expect(out.deactivated).toEqual([3])
    expect(m.deactivated).toEqual([3])
  })

  it("keeps the account active on a transient failure so the next tick retries", async () => {
    const m = memoryStore([{ id: 4, network: "tiktok", refreshToken: "rt" }])
    const out = await runRefreshSocialTokens({
      store: m.store,
      refresh: async () => {
        throw new Error("fetch failed: ECONNRESET")
      },
    })
    expect(out.retried).toEqual([4])
    expect(m.deactivated).toEqual([])
    expect(m.saved[4]).toBeUndefined()
  })

  it("treats a missing OAuth client configuration as transient", async () => {
    const m = memoryStore([{ id: 5, network: "linkedin", refreshToken: "rt" }])
    await runRefreshSocialTokens({
      store: m.store,
      refresh: async () => {
        throw new Error("OAuth credentials for [linkedin] are not configured or disabled.")
      },
    })
    expect(m.deactivated).toEqual([])
  })

  it("one dead token does not stop the others from refreshing", async () => {
    const m = memoryStore([
      { id: 6, network: "twitter", refreshToken: "dead" },
      { id: 7, network: "twitter", refreshToken: "ok" },
    ])
    const out = await runRefreshSocialTokens({
      store: m.store,
      refresh: async (_n, rt) => {
        if (rt === "dead") throw new Error("unauthorized_client")
        return { access_token: "at", expires_in: 100 }
      },
    })
    expect(out.deactivated).toEqual([6])
    expect(out.refreshed).toEqual([7])
  })
})

describe("isPermanentRefreshFailure", () => {
  it.each(["invalid_grant", "INVALID_REQUEST", "invalid_client", "Unauthorized"])(
    "%s is permanent",
    (marker) => expect(isPermanentRefreshFailure(new Error(`x ${marker} y`))).toBe(true)
  )
  it.each(["503 Service Unavailable", "timeout", "No access_token returned."])(
    "%s is transient",
    (msg) => expect(isPermanentRefreshFailure(new Error(msg))).toBe(false)
  )
})
