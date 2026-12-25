import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { dispatch, QUEUES } from "@/lib/queue"
import { trackUsage } from "@/lib/usage"
import { getDriver, type PublishAccount, type PublishPostData, type SocialDriver } from "./drivers"
import { PermanentPublishError } from "./errors"
import { refreshToken as oauthRefresh, type OAuthTokens } from "./oauth"
import {
  decodeAccessToken,
  decodeRefreshToken,
  encodeAccessToken,
  encodeRefreshToken,
} from "./token"

/**
 * Real social publishing — the Next.js port of
 * app/Modules/Social/Services/SocialPublisher.php + Jobs/PublishSocialPostJob.php.
 *
 * Called by the `social:publish` worker with just a post id. Resolves the post,
 * fans out to each targeted account's driver, captures per-account results
 * (real success / error), and writes the final post status. Accounts already
 * marked published are skipped on retry (idempotent).
 *
 * Persistence goes through a small `PublishStore` so the pipeline can be unit
 * tested with an in-memory store and a stubbed `fetch`.
 */

/** Networks whose tokens can be refreshed programmatically at publish time. */
export const REFRESHABLE_NETWORKS = ["twitter", "youtube", "tiktok", "linkedin"] as const

/** PublishSocialPostJob::$tries / backoff() / $timeout. */
export const PUBLISH_TRIES = 3
export const PUBLISH_BACKOFF_SECONDS = [60, 180]
export const PUBLISH_TIMEOUT_MS = 300_000

export interface PublishResult {
  status: "published" | "failed"
  post_id?: string | null
  error?: string
}

export interface PublisherPost {
  id: number
  workspace_id: number
  status: string
  title: string | null
  body: string | null
  media_urls: string[]
  target_accounts: number[]
}

export interface PublisherAccount {
  id: number
  network: string
  account_id: string
  active: boolean
  token_expires_at: Date | null
  /** Decrypted tokens. */
  accessToken: string
  refreshToken: string | null
  meta: Record<string, unknown> | null
}

export interface PublisherLink {
  id: number
  status: string
  platform_post_id: string | null
}

export interface PublishStore {
  findPost(id: number): Promise<PublisherPost | null>
  setPostStatus(id: number, status: "publishing" | "failed"): Promise<void>
  findAccounts(workspaceId: number, ids: number[]): Promise<PublisherAccount[]>
  /** firstOrCreate the per-account link row. */
  ensureLink(postId: number, accountId: number): Promise<PublisherLink>
  updateLink(
    linkId: number,
    data: { status: "published" | "failed"; platform_post_id?: string; error?: string | null }
  ): Promise<void>
  saveTokens(
    accountId: number,
    tokens: { accessToken: string; refreshToken: string | null; expiresAt: Date | null }
  ): Promise<void>
  saveProgress(postId: number, results: Record<string, PublishResult>): Promise<void>
  finalize(
    postId: number,
    data: { status: "published" | "failed"; results: Record<string, PublishResult> }
  ): Promise<void>
  trackUsage(workspaceId: number): Promise<void>
}

export interface PublishDeps {
  store?: PublishStore
  getDriver?: (network: string) => SocialDriver | null
  refresh?: (network: string, refreshToken: string) => Promise<OAuthTokens>
  now?: () => Date
}

const numbers = (v: unknown): number[] =>
  Array.isArray(v) ? v.map((x) => Number(x)).filter((n) => Number.isFinite(n)) : []

/** Prisma-backed store (tokens are encrypted at rest — see token.ts). */
export const prismaPublishStore: PublishStore = {
  async findPost(id) {
    const post = await prisma.socialMediaPost.findUnique({ where: { id } })
    if (!post) return null
    return {
      id: post.id,
      workspace_id: post.workspace_id,
      status: post.status,
      title: post.title,
      body: post.body,
      media_urls: ((post.media_urls as unknown as unknown[]) ?? []).map((u) => String(u)),
      target_accounts: numbers(post.target_accounts),
    }
  },
  async setPostStatus(id, status) {
    await prisma.socialMediaPost.update({ where: { id }, data: { status } })
  },
  async findAccounts(workspaceId, ids) {
    // Scope accounts to the post's own workspace to prevent cross-workspace publishing.
    const rows = await prisma.socialMediaAccount.findMany({
      where: { workspace_id: workspaceId, id: { in: ids } },
    })
    return rows.map((a) => ({
      id: a.id,
      network: a.network,
      account_id: a.account_id,
      active: a.active,
      token_expires_at: a.token_expires_at,
      accessToken: decodeAccessToken(a.access_token),
      refreshToken: decodeRefreshToken(a.refresh_token),
      meta: (a.meta as Record<string, unknown> | null) ?? null,
    }))
  },
  async ensureLink(postId, accountId) {
    const link = await prisma.socialMediaPostAccount.upsert({
      where: { post_id_social_account_id: { post_id: postId, social_account_id: accountId } },
      create: { post_id: postId, social_account_id: accountId, status: "pending" },
      update: {},
    })
    return { id: link.id, status: link.status, platform_post_id: link.platform_post_id }
  },
  async updateLink(linkId, data) {
    await prisma.socialMediaPostAccount.update({
      where: { id: linkId },
      data:
        data.status === "published"
          ? {
              status: "published",
              platform_post_id: data.platform_post_id ?? null,
              published_at: new Date(),
              error: null,
            }
          : { status: "failed", error: data.error ?? null },
    })
  },
  async saveTokens(accountId, tokens) {
    await prisma.socialMediaAccount.update({
      where: { id: accountId },
      data: {
        access_token: encodeAccessToken(tokens.accessToken),
        refresh_token: tokens.refreshToken ? encodeRefreshToken(tokens.refreshToken) : null,
        token_expires_at: tokens.expiresAt,
      },
    })
  },
  async saveProgress(postId, results) {
    await prisma.socialMediaPost.update({
      where: { id: postId },
      data: { publish_results: results as unknown as Prisma.InputJsonValue },
    })
  },
  async finalize(postId, data) {
    await prisma.socialMediaPost.update({
      where: { id: postId },
      data: {
        status: data.status,
        published_at: data.status === "published" ? new Date() : null,
        publish_results: data.results as unknown as Prisma.InputJsonValue,
      },
    })
  },
  async trackUsage(workspaceId) {
    await trackUsage(workspaceId, "social_posts")
  },
}

/**
 * Fail fast (permanently) on disconnected accounts and expired tokens,
 * refreshing the token inline when the network supports it
 * (SocialPublisher::assertAccountUsable). Mutates `account` with fresh tokens.
 */
export async function assertAccountUsable(
  account: PublisherAccount,
  deps: Required<Pick<PublishDeps, "store" | "refresh" | "now">>
): Promise<void> {
  if (!account.active) {
    throw new PermanentPublishError("Account is disconnected. Reconnect it from Social settings.")
  }

  const expired =
    account.token_expires_at !== null && account.token_expires_at.getTime() < deps.now().getTime()
  if (!expired) return

  const refreshable = (REFRESHABLE_NETWORKS as readonly string[]).includes(account.network)
  if (!refreshable || !account.refreshToken) {
    throw new PermanentPublishError(
      "Access token has expired. Reconnect the account from Social settings."
    )
  }

  try {
    const refreshed = await deps.refresh(account.network, account.refreshToken)
    if (!refreshed.access_token) throw new Error("No access_token returned.")

    const expiresAt =
      refreshed.expires_in != null
        ? new Date(deps.now().getTime() + Number(refreshed.expires_in) * 1000)
        : null
    const refreshToken = refreshed.refresh_token ?? account.refreshToken

    await deps.store.saveTokens(account.id, {
      accessToken: refreshed.access_token,
      refreshToken,
      expiresAt,
    })
    account.accessToken = refreshed.access_token
    account.refreshToken = refreshToken
    account.token_expires_at = expiresAt
  } catch (err) {
    console.warn("[social] publish-time token refresh failed", {
      network: account.network,
      account_id: account.id,
      error: err instanceof Error ? err.message : String(err),
    })
    throw new PermanentPublishError(
      "Access token expired and could not be refreshed. Reconnect the account from Social settings."
    )
  }
}

/**
 * Publish a post to all its target accounts.
 *
 * While retry attempts remain (`finalAttempt = false`), a transient failure on
 * any account keeps the post in `publishing` and throws, so the job is retried
 * with backoff; accounts whose link row is already `published` are skipped on
 * the next run. Only on the final attempt (or full success) is the post's
 * status finalized. Usage is metered only on a successful publish.
 */
export async function publishPost(
  postId: number,
  opts: { finalAttempt?: boolean } & PublishDeps = {}
): Promise<void> {
  const finalAttempt = opts.finalAttempt ?? true
  const store = opts.store ?? prismaPublishStore
  const driverFor = opts.getDriver ?? getDriver
  const deps = { store, refresh: opts.refresh ?? oauthRefresh, now: opts.now ?? (() => new Date()) }

  const post = await store.findPost(postId)

  // Post deleted, already fully published, or reverted to draft — nothing to do.
  if (!post || post.status === "published" || post.status === "draft") return

  await store.setPostStatus(post.id, "publishing")

  const accounts = await store.findAccounts(post.workspace_id, post.target_accounts)

  const postData: PublishPostData = {
    id: post.id,
    title: post.title,
    body: post.body ?? "",
    media_urls: post.media_urls,
  }

  const results: Record<string, PublishResult> = {}
  let retryableFailures = 0

  for (const account of accounts) {
    const link = await store.ensureLink(post.id, account.id)

    // On retry, skip accounts already successfully published.
    if (link.status === "published") {
      results[account.id] = { status: "published", post_id: link.platform_post_id }
      continue
    }

    try {
      await assertAccountUsable(account, deps)

      const driver = driverFor(account.network)
      if (!driver) throw new PermanentPublishError(`No driver for network ${account.network}.`)

      const publishAccount: PublishAccount = {
        id: account.id,
        network: account.network,
        account_id: account.account_id,
        accessToken: account.accessToken,
        meta: account.meta,
      }

      const platformId = await driver.publish(publishAccount, postData)
      await store.updateLink(link.id, { status: "published", platform_post_id: platformId })
      results[account.id] = { status: "published", post_id: platformId }
    } catch (err) {
      if (err instanceof PermanentPublishError) {
        // Retrying will not fix these — record the reason and move on.
        await store.updateLink(link.id, { status: "failed", error: err.message })
        results[account.id] = { status: "failed", error: err.message }
        continue
      }
      // Transient (API error, timeout, rate limit) — full details go to the log.
      console.error("[social] publish failed", {
        post_id: post.id,
        account_id: account.id,
        network: account.network,
        error: err instanceof Error ? err.message : String(err),
      })
      await store.updateLink(link.id, {
        status: "failed",
        error: "Publish failed. See application logs for details.",
      })
      results[account.id] = { status: "failed" }
      retryableFailures++
    }
  }

  // Transient failures with retries left: persist progress, keep the post in
  // `publishing`, and throw so the job is retried with backoff.
  if (retryableFailures > 0 && !finalAttempt) {
    await store.saveProgress(post.id, results)
    throw new Error(`${retryableFailures} account(s) failed transiently; job will retry.`)
  }

  const succeeded = Object.values(results).filter((r) => r.status === "published").length
  // Zero successes (incl. no targeted accounts) → failed; partial success still marks published.
  const allFailed = succeeded === 0

  await store.finalize(post.id, { status: allFailed ? "failed" : "published", results })

  // UsageMeter::track only on a successful publish (SocialPublisher.php:117-119).
  if (!allFailed) await store.trackUsage(post.workspace_id)
}

/**
 * All retries exhausted (or the job timed out / crashed): never leave the post
 * stuck in `publishing` — the scheduler only re-picks `scheduled` posts
 * (PublishSocialPostJob::failed).
 */
export async function markPublishJobFailed(
  postId: number,
  error: unknown,
  store: PublishStore = prismaPublishStore
): Promise<void> {
  try {
    const post = await store.findPost(postId)
    if (post && (post.status === "publishing" || post.status === "scheduled")) {
      await store.setPostStatus(post.id, "failed")
    }
  } catch (e) {
    console.error("[social] could not flag post as failed", { post_id: postId, error: String(e) })
  }
  console.error("[social] post publish job failed permanently", {
    post_id: postId,
    error: error instanceof Error ? error.message : String(error),
  })
}

class PublishTimeoutError extends Error {}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new PublishTimeoutError(`Publish job timed out after ${ms / 1000}s.`)),
      ms
    )
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

export interface PublishJobDeps extends PublishDeps {
  /** Re-enqueue the job for the next attempt after `delayMs`. */
  requeue?: (payload: { postId: number; attempt: number }, delayMs: number) => Promise<unknown>
  timeoutMs?: number
}

/**
 * The `social:publish` job body — port of PublishSocialPostJob::handle + failed().
 *
 * Retries are managed here rather than by BullMQ so the Laravel schedule is
 * reproduced exactly: 3 tries, 60s then 180s backoff, a 300s job timeout, and
 * a `failed` hook that flips a stranded post to `failed`. The function never
 * throws, so the queue's own (exponential 5s) retry never kicks in on top.
 */
export async function runPublishJob(
  data: { postId?: unknown; attempt?: unknown },
  deps: PublishJobDeps = {}
): Promise<void> {
  const postId = Number(data.postId)
  if (!Number.isInteger(postId) || postId <= 0) return
  const attempt = Math.max(1, Number(data.attempt ?? 1) || 1)
  const finalAttempt = attempt >= PUBLISH_TRIES

  try {
    await withTimeout(
      publishPost(postId, { ...deps, finalAttempt }),
      deps.timeoutMs ?? PUBLISH_TIMEOUT_MS
    )
  } catch (err) {
    // A timed-out run may still be in flight; re-running it could double-post,
    // so a timeout is terminal. Everything else retries while attempts remain.
    if (!finalAttempt && !(err instanceof PublishTimeoutError)) {
      const delayMs =
        (PUBLISH_BACKOFF_SECONDS[attempt - 1] ?? PUBLISH_BACKOFF_SECONDS.at(-1) ?? 60) * 1000
      try {
        const requeue =
          deps.requeue ??
          ((payload, delay) => dispatch(QUEUES.social, "publish", payload, { delay, attempts: 1 }))
        await requeue({ postId, attempt: attempt + 1 }, delayMs)
        return
      } catch (queueErr) {
        err = queueErr
      }
    }
    await markPublishJobFailed(postId, err, deps.store)
  }
}
