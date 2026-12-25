import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { timedFetch } from "../http"

/**
 * LinkedIn publisher — port of Services/Drivers/LinkedInDriver.php.
 * Publishes a text UGC post as the authenticated member (urn:li:person:<id>).
 */
export const linkedinDriver: SocialDriver = {
  network() {
    return "linkedin"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const res = await timedFetch(
      "https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName,profilePicture(displayImage~:playableStreams))",
      { headers: { authorization: `Bearer ${accessToken}` } }
    )
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>

    const profilePicture = json.profilePicture as
      | { "displayImage~"?: { elements?: Array<{ identifiers?: Array<{ identifier?: string }> }> } }
      | undefined
    const elements = profilePicture?.["displayImage~"]?.elements ?? []
    const pictureUrl = elements.length > 0 ? elements[0]?.identifiers?.[0]?.identifier ?? null : null

    return {
      account_id: String(json.id ?? ""),
      name: `${String(json.localizedFirstName ?? "")} ${String(json.localizedLastName ?? "")}`.trim(),
      picture_url: pictureUrl,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const urn = `urn:li:person:${account.account_id}`
    const res = await timedFetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify({
        author: urn,
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: { text: post.body ?? "" },
            shareMediaCategory: "NONE",
          },
        },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      }),
    })
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!json.id) throw new Error(`LinkedIn publish failed: ${JSON.stringify(json)}`)
    return String(json.id)
  },
}
