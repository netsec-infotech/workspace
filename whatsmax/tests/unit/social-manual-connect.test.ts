import { describe, it, expect, afterEach, vi } from "vitest"
import { manualConnect, type ManualConnectStore } from "@/modules/social/services/manual-connect"
import { HttpError } from "@/lib/api"
import type { OAuthAccountData } from "@/modules/social/services/social-service"
import type { SocialDriver } from "@/modules/social/services/drivers"

/**
 * Mirrors tests/Feature/Social/ManualSocialAccountConnectTest.php. Platform
 * calls are stubbed: non-Meta networks through the driver seam, Meta through a
 * stubbed global fetch (the Graph page lookup is a plain HTTP GET).
 */

function memoryStore(existingRefresh: string | null = null) {
  const upserts: OAuthAccountData[] = []
  const store: ManualConnectStore = {
    async existingRefreshToken() {
      return existingRefresh
    },
    async upsert(_ws, data) {
      upserts.push(data)
      return { id: 1, network: data.network, account_id: data.account_id, name: data.name ?? null, active: true }
    },
  }
  return { store, upserts }
}

const driverReturning = (info: { account_id: string; name: string; picture_url: string | null } | Error): SocialDriver => ({
  network: () => "stub",
  publish: async () => "x",
  fetchAccountInfo: async () => {
    if (info instanceof Error) throw info
    return info
  },
})

const noRefresh = async () => {
  throw new Error("refresh unavailable")
}

async function expect422(p: Promise<unknown>, pattern: RegExp) {
  await p.then(
    () => {
      throw new Error("expected a 422")
    },
    (err: unknown) => {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(422)
      expect((err as HttpError).message).toMatch(pattern)
    }
  )
}

afterEach(() => vi.unstubAllGlobals())

describe("manualConnect — single-profile networks", () => {
  it("verifies the token against the platform and stores the fetched profile", async () => {
    const m = memoryStore()
    const res = await manualConnect(1, "twitter", { access_token: "  tok  " }, {
      store: m.store,
      getDriver: () => driverReturning({ account_id: "42", name: "Acme", picture_url: "https://p/x.png" }),
      refresh: noRefresh,
    })
    expect(res.message).toBe("Twitter account connected.")
    expect(m.upserts[0]).toMatchObject({
      network: "twitter",
      account_id: "42",
      name: "Acme",
      picture_url: "https://p/x.png",
      access_token: "tok",
      refresh_token: null,
      token_expires_at: null,
    })
  })

  it("rejects a token the platform does not recognise (no account id)", async () => {
    const m = memoryStore()
    await expect422(
      manualConnect(1, "linkedin", { access_token: "bad" }, {
        store: m.store,
        getDriver: () => driverReturning({ account_id: "", name: "", picture_url: null }),
        refresh: noRefresh,
      }),
      /Linkedin rejected the token/
    )
    expect(m.upserts).toHaveLength(0)
  })

  it("rejects when the platform call throws", async () => {
    const m = memoryStore()
    await expect422(
      manualConnect(1, "youtube", { access_token: "bad" }, {
        store: m.store,
        getDriver: () => driverReturning(new Error("network down")),
        refresh: noRefresh,
      }),
      /rejected the token/
    )
  })

  it("falls back to the account id as name when the platform returns none", async () => {
    const m = memoryStore()
    await manualConnect(1, "tiktok", { access_token: "t" }, {
      store: m.store,
      getDriver: () => driverReturning({ account_id: "open-id", name: "", picture_url: null }),
      refresh: noRefresh,
    })
    expect(m.upserts[0].name).toBe("open-id")
  })

  it("stores the pasted refresh token and learns the real expiry via an immediate refresh", async () => {
    const m = memoryStore()
    const now = new Date("2026-09-18T10:00:00Z")
    await manualConnect(1, "twitter", { access_token: "pasted", refresh_token: "rt" }, {
      store: m.store,
      now: () => now,
      getDriver: () => driverReturning({ account_id: "42", name: "A", picture_url: null }),
      refresh: async (network, rt) => {
        expect(network).toBe("twitter")
        expect(rt).toBe("rt")
        return { access_token: "fresh", refresh_token: "rt2", expires_in: 7200 }
      },
    })
    expect(m.upserts[0]).toMatchObject({
      access_token: "fresh",
      refresh_token: "rt2",
      token_expires_at: new Date("2026-09-18T12:00:00Z"),
    })
  })

  it("keeps the pasted token with no expiry when the immediate refresh fails", async () => {
    const m = memoryStore()
    await manualConnect(1, "twitter", { access_token: "pasted", refresh_token: "rt" }, {
      store: m.store,
      getDriver: () => driverReturning({ account_id: "42", name: "A", picture_url: null }),
      refresh: noRefresh,
    })
    expect(m.upserts[0]).toMatchObject({ access_token: "pasted", refresh_token: "rt", token_expires_at: null })
  })

  it("keeps a previously stored refresh token on re-connect when none is pasted", async () => {
    const m = memoryStore("old-rt")
    await manualConnect(1, "youtube", { access_token: "again" }, {
      store: m.store,
      getDriver: () => driverReturning({ account_id: "chan", name: "C", picture_url: null }),
      refresh: async (_n, rt) => {
        expect(rt).toBe("old-rt")
        return { access_token: "renewed", refresh_token: "old-rt", expires_in: 3600 }
      },
    })
    expect(m.upserts[0].refresh_token).toBe("old-rt")
    expect(m.upserts[0].access_token).toBe("renewed")
  })
})

function stubGraph(responder: (url: string) => unknown) {
  const calls: string[] = []
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = String(input)
    calls.push(url)
    return new Response(JSON.stringify(responder(url)), {
      status: 200,
      headers: { "content-type": "application/json" },
    })
  })
  return calls
}

describe("manualConnect — Facebook / Instagram pages", () => {
  it("requires a page id", async () => {
    const m = memoryStore()
    await expect422(manualConnect(1, "facebook", { access_token: "t" }, { store: m.store }), /page id/i)
  })

  it("fetches the Page, swaps to the Page token and stores the page id", async () => {
    const calls = stubGraph(() => ({
      id: "123",
      name: "My Page",
      access_token: "page-token",
      picture: { data: { url: "https://p/pic.png" } },
    }))
    const m = memoryStore()
    const res = await manualConnect(1, "facebook", { access_token: "user-token", page_id: "123" }, { store: m.store })
    expect(calls[0]).toContain("https://graph.facebook.com/v19.0/123?")
    expect(calls[0]).toContain("access_token=user-token")
    expect(res.message).toBe("Facebook Page My Page connected.")
    expect(m.upserts[0]).toMatchObject({
      network: "facebook",
      account_id: "123",
      name: "My Page",
      picture_url: "https://p/pic.png",
      access_token: "page-token",
      refresh_token: null,
      token_expires_at: null,
      meta: { page_id: "123" },
    })
  })

  it("falls back to the pasted token when the Page returns none", async () => {
    stubGraph(() => ({ id: "123", name: "P" }))
    const m = memoryStore()
    await manualConnect(1, "facebook", { access_token: "pasted", page_id: "123" }, { store: m.store })
    expect(m.upserts[0].access_token).toBe("pasted")
  })

  it("surfaces the Graph error message", async () => {
    stubGraph(() => ({ error: { message: "Invalid OAuth access token.", code: 190 } }))
    const m = memoryStore()
    await expect422(
      manualConnect(1, "facebook", { access_token: "bad", page_id: "123" }, { store: m.store }),
      /Could not fetch the Facebook Page: Invalid OAuth access token\./
    )
    expect(m.upserts).toHaveLength(0)
  })

  it("resolves the linked Instagram Business account and names it by @username", async () => {
    const calls = stubGraph(() => ({
      id: "123",
      name: "My Page",
      access_token: "page-token",
      instagram_business_account: { id: "ig-9", username: "acme", profile_picture_url: "https://p/ig.png" },
    }))
    const m = memoryStore()
    const res = await manualConnect(1, "instagram", { access_token: "user-token", page_id: "123" }, { store: m.store })
    expect(calls[0]).toContain("instagram_business_account")
    expect(res.message).toBe("Instagram account @acme connected.")
    expect(m.upserts[0]).toMatchObject({
      network: "instagram",
      account_id: "ig-9",
      name: "@acme",
      picture_url: "https://p/ig.png",
      access_token: "page-token",
      meta: { page_id: "123" },
    })
  })

  it("rejects a Page with no linked Instagram Business account", async () => {
    stubGraph(() => ({ id: "123", name: "My Page", access_token: "pt" }))
    const m = memoryStore()
    await expect422(
      manualConnect(1, "instagram", { access_token: "t", page_id: "123" }, { store: m.store }),
      /No Instagram Business account is linked/
    )
    expect(m.upserts).toHaveLength(0)
  })
})
