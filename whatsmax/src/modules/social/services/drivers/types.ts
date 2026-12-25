/**
 * Driver contracts — the Next.js port of
 * app/Modules/Social/Services/Drivers/SocialNetworkInterface.php.
 *
 * A driver owns the real network API calls for one social platform: publishing
 * a post (returning the platform post id) and fetching basic account info after
 * OAuth. All credential decryption happens before a driver is invoked — drivers
 * receive an already-decrypted access token on `PublishAccount`.
 */

export interface PublishAccount {
  id: number
  network: string
  /** Platform-side id (page id / user id / channel id / open id). */
  account_id: string
  /** Decrypted OAuth access token. */
  accessToken: string
  /** Free-form platform metadata (e.g. `{ page_id }`). */
  meta: Record<string, unknown> | null
}

export interface PublishPostData {
  id: number
  title?: string | null
  body: string
  media_urls: string[]
  /** Optional local path to an already-downloaded video (YouTube). */
  video_path?: string | null
  /** Optional external link (Facebook text post). */
  link?: string | null
  /** YouTube privacy status: private | public | unlisted. */
  privacy?: string | null
  /** YouTube description override. */
  description?: string | null
  /** YouTube tags. */
  tags?: string[] | null
}

export interface AccountInfo {
  account_id: string
  name: string
  picture_url: string | null
}

export interface SocialDriver {
  network(): string
  publish(account: PublishAccount, post: PublishPostData): Promise<string>
  fetchAccountInfo(accessToken: string): Promise<AccountInfo>
}
