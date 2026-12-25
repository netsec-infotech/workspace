import { describe, it, expect, afterEach, vi } from "vitest"
import { instagramDriver, instagramPoll } from "@/modules/social/services/drivers/instagram"
import { tiktokDriver } from "@/modules/social/services/drivers/tiktok"
import { youtubeDriver } from "@/modules/social/services/drivers/youtube"
import { PermanentPublishError } from "@/modules/social/services/errors"

/** Instagram container poll (InstagramSocialDriver::waitForContainer) + media guards. */

const account = { id: 1, network: "instagram", account_id: "ig-1", accessToken: "tok", meta: null }

function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const calls: string[] = []
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push(url)
    return new Response(JSON.stringify(handler(url, init)), { status: 200 })
  })
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  instagramPoll.intervalMs = 2000
  instagramPoll.maxAttempts = 10
})

describe("instagramDriver.publish", () => {
  it("requires an image (permanent, user-visible error)", async () => {
    await expect(
      instagramDriver.publish(account, { id: 1, body: "x", media_urls: [] })
    ).rejects.toBeInstanceOf(PermanentPublishError)
  })

  it("waits for the container to be FINISHED before media_publish", async () => {
    instagramPoll.intervalMs = 1
    let statusChecks = 0
    const calls = stubFetch((url) => {
      if (url.endsWith("/ig-1/media")) return { id: "c-1" }
      if (url.includes("/c-1?fields=status_code")) {
        statusChecks++
        return { status_code: statusChecks < 3 ? "IN_PROGRESS" : "FINISHED" }
      }
      if (url.endsWith("/ig-1/media_publish")) return { id: "media-9" }
      return {}
    })
    const id = await instagramDriver.publish(account, { id: 1, body: "cap", media_urls: ["https://x/i.jpg"] })
    expect(id).toBe("media-9")
    expect(statusChecks).toBe(3)
    // media_publish must come after the last status check.
    expect(calls.indexOf(calls.find((c) => c.endsWith("/media_publish"))!)).toBeGreaterThan(
      calls.lastIndexOf(calls.find((c) => c.includes("status_code"))!)
    )
  })

  it("fails (transiently) when the container errors or never finishes", async () => {
    instagramPoll.intervalMs = 1
    instagramPoll.maxAttempts = 2
    stubFetch((url) => (url.endsWith("/ig-1/media") ? { id: "c-2" } : { status_code: "ERROR" }))
    await expect(
      instagramDriver.publish(account, { id: 1, body: "cap", media_urls: ["https://x/i.jpg"] })
    ).rejects.toThrow(/container failed/)

    stubFetch((url) => (url.endsWith("/ig-1/media") ? { id: "c-3" } : { status_code: "IN_PROGRESS" }))
    await expect(
      instagramDriver.publish(account, { id: 1, body: "cap", media_urls: ["https://x/i.jpg"] })
    ).rejects.toThrow(/not ready after 2 checks/)
  })
})

describe("missing media is a permanent error", () => {
  it("TikTok", async () => {
    await expect(
      tiktokDriver.publish({ ...account, network: "tiktok" }, { id: 1, body: "x", media_urls: [" "] })
    ).rejects.toBeInstanceOf(PermanentPublishError)
  })
  it("YouTube", async () => {
    await expect(
      youtubeDriver.publish({ ...account, network: "youtube" }, { id: 1, body: "x", media_urls: [] })
    ).rejects.toBeInstanceOf(PermanentPublishError)
  })
})
