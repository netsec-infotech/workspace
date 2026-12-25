import { facebookDriver } from "./facebook"
import { instagramDriver } from "./instagram"
import { linkedinDriver } from "./linkedin"
import { twitterDriver } from "./twitter"
import { youtubeDriver } from "./youtube"
import { tiktokDriver } from "./tiktok"
import type { SocialDriver } from "./types"

/** network slug → driver. Mirrors SocialPublisher's driver map. */
export const drivers: Record<string, SocialDriver> = {
  facebook: facebookDriver,
  instagram: instagramDriver,
  linkedin: linkedinDriver,
  twitter: twitterDriver,
  youtube: youtubeDriver,
  tiktok: tiktokDriver,
}

export function getDriver(network: string): SocialDriver | null {
  return drivers[network] ?? null
}

export type { SocialDriver, PublishAccount, PublishPostData, AccountInfo } from "./types"
