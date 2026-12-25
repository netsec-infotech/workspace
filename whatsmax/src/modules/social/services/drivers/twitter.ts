import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { timedFetch } from "../http"

/**
 * X / Twitter publisher — port of Services/Drivers/TwitterDriver.php.
 * Posts a text tweet (truncated to 280 chars) via the v2 API using the
 * account's OAuth 2.0 bearer token.
 */
export const twitterDriver: SocialDriver = {
  network() {
    return "twitter"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const res = await timedFetch(
      "https://api.twitter.com/2/users/me?user.fields=profile_image_url,name",
      { headers: { authorization: `Bearer ${accessToken}` } }
    )
    const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown> }
    const user = json.data ?? {}
    return {
      account_id: String(user.id ?? ""),
      name: String(user.name ?? ""),
      picture_url: (user.profile_image_url as string | undefined) ?? null,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const text = [...(post.body ?? "")].slice(0, 280).join("")
    const res = await timedFetch("https://api.twitter.com/2/tweets", {
      method: "POST",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ text }),
    })
    const json = (await res.json().catch(() => ({}))) as { data?: { id?: string } }
    const id = json.data?.id
    if (!id) throw new Error(`Twitter publish failed: ${JSON.stringify(json)}`)
    return String(id)
  },
}
