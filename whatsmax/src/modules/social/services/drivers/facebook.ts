import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { timedFetch } from "../http"

const GRAPH = "https://graph.facebook.com/v19.0"

async function graphJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await timedFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  return (await res.json().catch(() => ({}))) as Record<string, unknown>
}

/**
 * Facebook Page publisher — port of Services/Drivers/FacebookDriver.php.
 *   - 1 image  → POST /{page}/photos (published)
 *   - N images → upload each unpublished, then POST /{page}/feed with attached_media
 *   - 0 images → text (optionally link) post to /{page}/feed
 */
export const facebookDriver: SocialDriver = {
  network() {
    return "facebook"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const url = `${GRAPH}/me?fields=id,name,picture&access_token=${encodeURIComponent(accessToken)}`
    const res = await timedFetch(url)
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
    const picture = json.picture as { data?: { url?: string } } | undefined
    return {
      account_id: String(json.id ?? ""),
      name: String(json.name ?? ""),
      picture_url: picture?.data?.url ?? null,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const pageId = String((account.meta?.page_id as string | undefined) ?? account.account_id)
    const token = account.accessToken
    const message = post.body ?? ""
    const mediaUrls = (post.media_urls ?? []).filter((u) => u && u.trim() !== "")

    // Single image → published photo
    if (mediaUrls.length === 1) {
      const res = await graphJson(`${GRAPH}/${pageId}/photos`, {
        url: mediaUrls[0],
        caption: message,
        access_token: token,
      })
      if (!res.id) throw new Error(`Facebook photo publish failed: ${JSON.stringify(res)}`)
      return String(res.post_id ?? res.id)
    }

    // Multiple images → upload unpublished, then publish together
    if (mediaUrls.length > 1) {
      const attachedMedia: { media_fbid: string }[] = []
      for (const url of mediaUrls) {
        const upload = await graphJson(`${GRAPH}/${pageId}/photos`, {
          url,
          published: false,
          access_token: token,
        })
        if (!upload.id) throw new Error(`Facebook photo upload failed: ${JSON.stringify(upload)}`)
        attachedMedia.push({ media_fbid: String(upload.id) })
      }

      const res = await graphJson(`${GRAPH}/${pageId}/feed`, {
        message,
        attached_media: attachedMedia,
        access_token: token,
      })
      if (!res.id) throw new Error(`Facebook multi-photo publish failed: ${JSON.stringify(res)}`)
      return String(res.id)
    }

    // Text-only (optionally with link)
    const res = await graphJson(`${GRAPH}/${pageId}/feed`, {
      message,
      ...(post.link ? { link: post.link } : {}),
      access_token: token,
    })
    if (!res.id) throw new Error(`Facebook publish failed: ${JSON.stringify(res)}`)
    return String(res.id)
  },
}
