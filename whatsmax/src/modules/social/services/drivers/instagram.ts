import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { PermanentPublishError } from "../errors"
import { jsonOf, timedFetch } from "../http"

const GRAPH = "https://graph.facebook.com/v19.0"

/** Delay between container status checks (InstagramSocialDriver: sleep(2)). */
export const instagramPoll = { intervalMs: 2000, maxAttempts: 10 }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function graphJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await timedFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  return jsonOf(res)
}

/**
 * Wait until the media container finishes processing — publishing immediately
 * fails intermittently with "Media ID is not available"
 * (InstagramSocialDriver::waitForContainer).
 */
async function waitForContainer(creationId: string, token: string): Promise<void> {
  const { maxAttempts, intervalMs } = instagramPoll
  for (let i = 0; i < maxAttempts; i++) {
    const res = await timedFetch(
      `${GRAPH}/${creationId}?fields=status_code&access_token=${encodeURIComponent(token)}`,
      {},
      15_000
    )
    const json = await jsonOf(res)
    const status = json.status_code

    if (status === "FINISHED") return
    if (status === "ERROR" || status === "EXPIRED") {
      throw new Error(`Instagram media container failed: ${JSON.stringify(json)}`)
    }
    await sleep(intervalMs)
  }
  throw new Error(`Instagram media container not ready after ${maxAttempts} checks.`)
}

/**
 * Instagram publisher — port of Services/Drivers/InstagramSocialDriver.php.
 * Three-step container flow: create media container, wait for it to finish
 * processing, then media_publish. Requires at least one image URL. Uses the
 * linked Page token (account.accessToken).
 */
export const instagramDriver: SocialDriver = {
  network() {
    return "instagram"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const url = `https://graph.instagram.com/me?fields=id,name,profile_picture_url&access_token=${encodeURIComponent(accessToken)}`
    const res = await timedFetch(url)
    const json = await jsonOf(res)
    return {
      account_id: String(json.id ?? ""),
      name: String(json.name ?? ""),
      picture_url: (json.profile_picture_url as string | undefined) ?? null,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const igUserId = account.account_id
    const token = account.accessToken
    const mediaUrls = (post.media_urls ?? []).filter((u) => u && u.trim() !== "")

    if (mediaUrls.length === 0) {
      throw new PermanentPublishError("Instagram posts require at least one image.")
    }

    // Step 1: create media container
    const container = await graphJson(`${GRAPH}/${igUserId}/media`, {
      caption: post.body ?? "",
      image_url: mediaUrls[0],
      access_token: token,
    })
    const creationId = container.id
    if (!creationId) {
      throw new Error(`Instagram container creation failed: ${JSON.stringify(container)}`)
    }

    // Step 2: wait until the container finishes processing
    await waitForContainer(String(creationId), token)

    // Step 3: publish container
    const res = await graphJson(`${GRAPH}/${igUserId}/media_publish`, {
      creation_id: creationId,
      access_token: token,
    })
    if (!res.id) throw new Error(`Instagram publish failed: ${JSON.stringify(res)}`)
    return String(res.id)
  },
}
