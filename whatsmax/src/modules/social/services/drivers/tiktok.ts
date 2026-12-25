import { prisma } from "@/lib/db"
import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { PermanentPublishError } from "../errors"
import { timedFetch } from "../http"

/** Status poll cadence (TikTokDriver: 3 × sleep(5)). */
export const tiktokPoll = { intervalMs: 5000, maxAttempts: 3 }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * TikTok publisher — port of Services/Drivers/TikTokDriver.php.
 * Initiates a PULL_FROM_URL video publish, then briefly polls the publish
 * status (3 × 5s) to capture the final post URL. The publish_id is always
 * returned/stored so a later job could resolve a slow-processing video.
 */
export const tiktokDriver: SocialDriver = {
  network() {
    return "tiktok"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const res = await timedFetch(
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",
      { headers: { authorization: `Bearer ${accessToken}` } }
    )
    const json = (await res.json().catch(() => ({}))) as { data?: { user?: Record<string, unknown> } }
    const user = json.data?.user ?? {}
    return {
      account_id: String(user.open_id ?? ""),
      name: String(user.display_name ?? ""),
      picture_url: (user.avatar_url as string | undefined) ?? null,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const videoUrl = ((post.media_urls ?? [])[0] ?? "").trim()
    if (!videoUrl) {
      throw new PermanentPublishError("TikTok publish requires a video in media_urls[0].")
    }

    const res = await timedFetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
      method: "POST",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        post_info: {
          title: post.title ?? post.body ?? "",
          privacy_level: "SELF_ONLY",
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: "PULL_FROM_URL",
          video_url: videoUrl,
        },
      }),
    })
    const json = (await res.json().catch(() => ({}))) as { data?: { publish_id?: string } }
    const publishId = json.data?.publish_id
    if (!publishId) throw new Error(`TikTok publish failed: ${JSON.stringify(json)}`)

    const postUrl = await pollPublishStatus(account.accessToken, publishId, tiktokPoll.maxAttempts)
    if (postUrl && post.id) {
      await prisma.socialMediaPost.update({
        where: { id: post.id },
        data: { provider_post_id: publishId, post_url: postUrl },
      })
    }

    console.info("[social] TikTok video published", { publish_id: publishId, url: postUrl })
    return publishId
  },
}

async function pollPublishStatus(
  accessToken: string,
  publishId: string,
  maxAttempts = 3
): Promise<string | null> {
  for (let i = 0; i < maxAttempts; i++) {
    await sleep(tiktokPoll.intervalMs)
    const res = await timedFetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ publish_id: publishId }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      data?: { status?: string; publicly_available_post_id?: string[] }
    }
    const status = json.data?.status ?? ""
    const postId = json.data?.publicly_available_post_id?.[0] ?? null

    if (status === "PUBLISH_COMPLETE" && postId) {
      return `https://www.tiktok.com/@me/video/${postId}`
    }
    if (status === "FAILED" || status === "CANCELED") {
      console.warn("[social] TikTok publish failed in poll", { status, publish_id: publishId })
      return null
    }
  }
  return null
}
