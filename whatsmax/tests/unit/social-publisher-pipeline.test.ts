import { describe, it, expect, beforeEach } from "vitest"
import {
  publishPost,
  runPublishJob,
  markPublishJobFailed,
  type PublishStore,
  type PublisherAccount,
  type PublisherPost,
  type PublishResult,
} from "@/modules/social/services/publisher"
import { PermanentPublishError } from "@/modules/social/services/errors"
import type { SocialDriver } from "@/modules/social/services/drivers"

/**
 * Mirrors Laravel tests/Feature/Social/ScheduledPostPipelineTest.php against
 * the ported publisher, using an in-memory store and stub drivers (no DB, no
 * network). The Prisma store is a thin adapter over the same interface.
 */

interface Link {
  id: number
  postId: number
  accountId: number
  status: string
  platform_post_id: string | null
  error: string | null
}

class MemoryStore implements PublishStore {
  posts = new Map<number, PublisherPost>()
  accounts = new Map<number, PublisherAccount>()
  links: Link[] = []
  progress: Record<number, Record<string, PublishResult>> = {}
  finalized: Record<number, { status: string; results: Record<string, PublishResult> }> = {}
  usage: number[] = []
  tokens: Record<number, { accessToken: string; refreshToken: string | null; expiresAt: Date | null }> = {}

  async findPost(id: number) {
    return this.posts.get(id) ?? null
  }
  async setPostStatus(id: number, status: "publishing" | "failed") {
    const p = this.posts.get(id)
    if (p) p.status = status
  }
  async findAccounts(workspaceId: number, ids: number[]) {
    return [...this.accounts.values()].filter(
      (a) => ids.includes(a.id) && this.accountWorkspace.get(a.id) === workspaceId
    )
  }
  accountWorkspace = new Map<number, number>()
  async ensureLink(postId: number, accountId: number) {
    let link = this.links.find((l) => l.postId === postId && l.accountId === accountId)
    if (!link) {
      link = { id: this.links.length + 1, postId, accountId, status: "pending", platform_post_id: null, error: null }
      this.links.push(link)
    }
    return { id: link.id, status: link.status, platform_post_id: link.platform_post_id }
  }
  async updateLink(linkId: number, data: { status: "published" | "failed"; platform_post_id?: string; error?: string | null }) {
    const link = this.links.find((l) => l.id === linkId)!
    link.status = data.status
    link.platform_post_id = data.platform_post_id ?? null
    link.error = data.error ?? null
  }
  async saveTokens(accountId: number, tokens: { accessToken: string; refreshToken: string | null; expiresAt: Date | null }) {
    this.tokens[accountId] = tokens
  }
  async saveProgress(postId: number, results: Record<string, PublishResult>) {
    this.progress[postId] = results
  }
  async finalize(postId: number, data: { status: "published" | "failed"; results: Record<string, PublishResult> }) {
    const p = this.posts.get(postId)
    if (p) p.status = data.status
    this.finalized[postId] = data
  }
  async trackUsage(workspaceId: number) {
    this.usage.push(workspaceId)
  }
}

const driver = (fn: (acct: PublisherAccount) => Promise<string>): SocialDriver => ({
  network: () => "stub",
  fetchAccountInfo: async () => ({ account_id: "", name: "", picture_url: null }),
  publish: async (acct) => fn(acct as unknown as PublisherAccount),
})

let store: MemoryStore
const WS = 7

function account(id: number, overrides: Partial<PublisherAccount> = {}): PublisherAccount {
  const a: PublisherAccount = {
    id,
    network: "twitter",
    account_id: `acct-${id}`,
    active: true,
    token_expires_at: null,
    accessToken: `tok-${id}`,
    refreshToken: null,
    meta: null,
    ...overrides,
  }
  store.accounts.set(id, a)
  store.accountWorkspace.set(id, WS)
  return a
}

function post(id: number, targets: number[], status = "publishing", media: string[] = []): PublisherPost {
  const p = { id, workspace_id: WS, status, title: null, body: "hello", media_urls: media, target_accounts: targets }
  store.posts.set(id, p)
  return p
}

beforeEach(() => {
  store = new MemoryStore()
})

describe("publishPost", () => {
  it("publishes to every target, records per-account results and meters usage once", async () => {
    account(1)
    account(2)
    post(10, [1, 2])
    const calls: number[] = []
    await publishPost(10, {
      store,
      getDriver: () => driver(async (a) => { calls.push(a.id); return `pid-${a.id}` }),
    })
    expect(calls).toEqual([1, 2])
    expect(store.posts.get(10)!.status).toBe("published")
    expect(store.finalized[10].results).toEqual({
      "1": { status: "published", post_id: "pid-1" },
      "2": { status: "published", post_id: "pid-2" },
    })
    expect(store.links.map((l) => l.status)).toEqual(["published", "published"])
    expect(store.usage).toEqual([WS])
  })

  it("does nothing for a draft or already-published post", async () => {
    account(1)
    post(10, [1], "draft")
    post(11, [1], "published")
    let calls = 0
    await publishPost(10, { store, getDriver: () => driver(async () => { calls++; return "x" }) })
    await publishPost(11, { store, getDriver: () => driver(async () => { calls++; return "x" }) })
    expect(calls).toBe(0)
    expect(store.posts.get(10)!.status).toBe("draft")
    expect(store.usage).toEqual([])
  })

  it("marks the post failed and does not meter when every account fails on the final attempt", async () => {
    account(1)
    post(10, [1])
    await publishPost(10, {
      store,
      finalAttempt: true,
      getDriver: () => driver(async () => { throw new Error("rate limited") }),
    })
    expect(store.posts.get(10)!.status).toBe("failed")
    expect(store.links[0].error).toBe("Publish failed. See application logs for details.")
    expect(store.usage).toEqual([])
  })

  it("a post with no target accounts ends up failed", async () => {
    post(10, [])
    await publishPost(10, { store, getDriver: () => driver(async () => "x") })
    expect(store.posts.get(10)!.status).toBe("failed")
  })

  it("partial success still marks the post published", async () => {
    account(1)
    account(2)
    post(10, [1, 2])
    await publishPost(10, {
      store,
      getDriver: () => driver(async (a) => { if (a.id === 2) throw new Error("boom"); return "ok" }),
    })
    expect(store.posts.get(10)!.status).toBe("published")
    expect(store.finalized[10].results["2"]).toEqual({ status: "failed" })
    expect(store.usage).toEqual([WS])
  })

  it("keeps the post publishing and throws on a transient failure while retries remain", async () => {
    account(1)
    account(2)
    post(10, [1, 2])
    await expect(
      publishPost(10, {
        store,
        finalAttempt: false,
        getDriver: () => driver(async (a) => { if (a.id === 2) throw new Error("503"); return `pid-${a.id}` }),
      })
    ).rejects.toThrow(/failed transiently/)
    expect(store.posts.get(10)!.status).toBe("publishing")
    expect(store.progress[10]["1"]).toEqual({ status: "published", post_id: "pid-1" })
    expect(store.finalized[10]).toBeUndefined()
    expect(store.usage).toEqual([])
  })

  it("skips accounts already published on retry (idempotent)", async () => {
    account(1)
    account(2)
    post(10, [1, 2])
    let attempts = 0
    let secondCalls = 0
    const d = () => driver(async (a) => {
      if (a.id === 1) { attempts++; return "pid-1" }
      secondCalls++
      if (secondCalls < 2) throw new Error("flaky")
      return "pid-2"
    })
    await expect(publishPost(10, { store, finalAttempt: false, getDriver: d })).rejects.toThrow()
    await publishPost(10, { store, finalAttempt: true, getDriver: d })
    // Account 1 was published on the first run and must not be published again.
    expect(attempts).toBe(1)
    expect(secondCalls).toBe(2)
    expect(store.posts.get(10)!.status).toBe("published")
    expect(store.finalized[10].results).toEqual({
      "1": { status: "published", post_id: "pid-1" },
      "2": { status: "published", post_id: "pid-2" },
    })
  })

  it("records permanent errors with their real message and does not retry them", async () => {
    account(1)
    post(10, [1])
    await expect(
      publishPost(10, {
        store,
        finalAttempt: false,
        getDriver: () => driver(async () => { throw new PermanentPublishError("TikTok publish requires a video in media_urls[0].") }),
      })
    ).resolves.toBeUndefined()
    expect(store.posts.get(10)!.status).toBe("failed")
    expect(store.finalized[10].results["1"]).toEqual({
      status: "failed",
      error: "TikTok publish requires a video in media_urls[0].",
    })
    expect(store.links[0].error).toMatch(/requires a video/)
  })

  it("fails permanently on a disconnected (inactive) account", async () => {
    account(1, { active: false })
    post(10, [1])
    let called = false
    await publishPost(10, { store, finalAttempt: false, getDriver: () => driver(async () => { called = true; return "x" }) })
    expect(called).toBe(false)
    expect(store.finalized[10].results["1"].error).toMatch(/disconnected/i)
  })

  it("fails permanently on an expired token with no refresh path", async () => {
    account(1, { network: "facebook", token_expires_at: new Date(Date.now() - 1000) })
    post(10, [1])
    await publishPost(10, { store, getDriver: () => driver(async () => "x") })
    expect(store.finalized[10].results["1"].error).toMatch(/expired.*Reconnect/i)
  })

  it("refreshes an expired token inline, persists it and publishes with the new token", async () => {
    account(1, { token_expires_at: new Date(Date.now() - 1000), refreshToken: "rt-old" })
    post(10, [1])
    const seen: string[] = []
    await publishPost(10, {
      store,
      refresh: async (network, rt) => {
        expect(network).toBe("twitter")
        expect(rt).toBe("rt-old")
        return { access_token: "tok-new", refresh_token: "rt-new", expires_in: 7200 }
      },
      getDriver: () => driver(async (a) => { seen.push(a.accessToken); return "pid" }),
    })
    expect(seen).toEqual(["tok-new"])
    expect(store.tokens[1].accessToken).toBe("tok-new")
    expect(store.tokens[1].refreshToken).toBe("rt-new")
    expect(store.tokens[1].expiresAt!.getTime()).toBeGreaterThan(Date.now() + 7000 * 1000)
    expect(store.posts.get(10)!.status).toBe("published")
  })

  it("fails permanently when the inline refresh itself fails", async () => {
    account(1, { token_expires_at: new Date(Date.now() - 1000), refreshToken: "rt" })
    post(10, [1])
    await publishPost(10, {
      store,
      finalAttempt: false,
      refresh: async () => { throw new Error("invalid_grant") },
      getDriver: () => driver(async () => "x"),
    })
    expect(store.posts.get(10)!.status).toBe("failed")
    expect(store.finalized[10].results["1"].error).toMatch(/could not be refreshed/)
  })

  it("never publishes to another workspace's account", async () => {
    account(1)
    store.accountWorkspace.set(1, WS + 1)
    post(10, [1])
    let called = false
    await publishPost(10, { store, getDriver: () => driver(async () => { called = true; return "x" }) })
    expect(called).toBe(false)
    expect(store.posts.get(10)!.status).toBe("failed")
  })
})

describe("runPublishJob (PublishSocialPostJob)", () => {
  it("re-enqueues with 60s then 180s backoff and finalizes on the third try", async () => {
    account(1)
    post(10, [1])
    const requeues: Array<{ attempt: number; delayMs: number }> = []
    const failing = () => driver(async () => { throw new Error("502") })
    const requeue = async (p: { postId: number; attempt: number }, delayMs: number) => {
      requeues.push({ attempt: p.attempt, delayMs })
    }

    await runPublishJob({ postId: 10 }, { store, getDriver: failing, requeue })
    expect(store.posts.get(10)!.status).toBe("publishing")
    await runPublishJob({ postId: 10, attempt: 2 }, { store, getDriver: failing, requeue })
    expect(store.posts.get(10)!.status).toBe("publishing")
    await runPublishJob({ postId: 10, attempt: 3 }, { store, getDriver: failing, requeue })

    expect(requeues).toEqual([
      { attempt: 2, delayMs: 60_000 },
      { attempt: 3, delayMs: 180_000 },
    ])
    expect(store.posts.get(10)!.status).toBe("failed")
  })

  it("flips a post stuck in publishing to failed when the job crashes (failed() hook)", async () => {
    account(1)
    post(10, [1])
    const crashingStore = Object.create(store) as MemoryStore
    crashingStore.ensureLink = async () => { throw new Error("db gone") }
    await runPublishJob({ postId: 10, attempt: 3 }, { store: crashingStore, getDriver: () => driver(async () => "x") })
    expect(store.posts.get(10)!.status).toBe("failed")
  })

  it("marks the post failed when the job times out", async () => {
    account(1)
    post(10, [1])
    await runPublishJob(
      { postId: 10 },
      {
        store,
        timeoutMs: 20,
        getDriver: () => driver(() => new Promise((r) => setTimeout(() => r("late"), 200))),
        requeue: async () => { throw new Error("should not requeue on timeout") },
      }
    )
    expect(store.posts.get(10)!.status).toBe("failed")
  })

  it("markPublishJobFailed leaves finished posts alone", async () => {
    post(10, [], "published")
    await markPublishJobFailed(10, new Error("x"), store)
    expect(store.posts.get(10)!.status).toBe("published")
  })
})
