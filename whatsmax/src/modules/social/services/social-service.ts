import type { Prisma, SocialMediaPost } from "@prisma/client"
import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { dispatch, QUEUES } from "@/lib/queue"
import { enforceLimit } from "@/lib/usage"
import { encodeAccessToken, encodeRefreshToken } from "./token"
import { SOCIAL_NETWORKS } from "../schemas"

/**
 * Social media module service — connect accounts, compose/list posts, and
 * publish. Mirrors the Laravel SocialPostController + SocialPublisher, scoped
 * to a single workspace. Actual network publishing runs in the `social:publish`
 * worker (src/modules/social/services/publisher.ts) via real platform drivers;
 * this service persists posts and enqueues that work.
 */

// ── Accounts ────────────────────────────────────────────────────────────────

/**
 * True when the user must re-authorize: the account was deactivated (dead
 * refresh token) or its token expired with no refresh path. An expired token
 * WITH a refresh token is fine — it renews automatically, both on the
 * 15-minute refresh schedule and inline at publish time
 * (SocialAccount::getNeedsReconnectAttribute).
 */
export function needsReconnect(
  account: { active: boolean; token_expires_at: Date | null; has_refresh_token: boolean },
  now: Date = new Date()
): boolean {
  if (!account.active) return true
  const expired =
    account.token_expires_at !== null && account.token_expires_at.getTime() < now.getTime()
  return expired && !account.has_refresh_token
}

/** List connected accounts for a workspace (tokens never returned). */
export async function listAccounts(workspaceId: number, onlyActive = false) {
  const rows = await prisma.socialMediaAccount.findMany({
    where: { workspace_id: workspaceId, ...(onlyActive ? { active: true } : {}) },
    select: {
      id: true,
      network: true,
      account_id: true,
      name: true,
      picture_url: true,
      active: true,
      token_expires_at: true,
      refresh_token: true,
      created_at: true,
    },
    orderBy: { id: "asc" },
  })
  return rows.map(({ refresh_token, ...a }) => ({
    ...a,
    needs_reconnect: needsReconnect({ ...a, has_refresh_token: !!refresh_token }),
  }))
}

export async function disconnectAccount(workspaceId: number, accountId: number) {
  const account = await prisma.socialMediaAccount.findFirst({
    where: { id: accountId, workspace_id: workspaceId },
  })
  if (!account) throw new HttpError(404, "Account not found.")
  await prisma.socialMediaAccount.delete({ where: { id: account.id } })
}

/** Data persisted by the OAuth callback after a successful token exchange. */
export interface OAuthAccountData {
  network: (typeof SOCIAL_NETWORKS)[number]
  account_id: string
  name?: string | null
  picture_url?: string | null
  access_token: string
  refresh_token?: string | null
  token_expires_at?: Date | null
  meta?: Record<string, unknown> | null
}

/**
 * Upsert a social account discovered via the OAuth flow, storing the access /
 * refresh tokens encrypted (SocialAccountController@callback → updateOrCreate).
 */
export async function upsertConnectedAccount(workspaceId: number, data: OAuthAccountData) {
  const payload = {
    name: data.name ?? null,
    picture_url: data.picture_url ?? null,
    access_token: encodeAccessToken(data.access_token),
    refresh_token: data.refresh_token ? encodeRefreshToken(data.refresh_token) : null,
    token_expires_at: data.token_expires_at ?? null,
    ...(data.meta ? { meta: data.meta as unknown as Prisma.InputJsonValue } : {}),
    active: true,
  }

  const existing = await prisma.socialMediaAccount.findFirst({
    where: { workspace_id: workspaceId, network: data.network, account_id: data.account_id },
  })

  if (existing) {
    return prisma.socialMediaAccount.update({ where: { id: existing.id }, data: payload })
  }

  return prisma.socialMediaAccount.create({
    data: {
      workspace_id: workspaceId,
      network: data.network,
      account_id: data.account_id,
      ...payload,
    },
  })
}

// ── Posts ───────────────────────────────────────────────────────────────────

export interface PostInput {
  title?: string | null
  body: string
  media_urls?: string[]
  target_accounts: number[]
  scheduled_at?: string | null
  timezone?: string | null
}

export interface BulkPostInput {
  title?: string | null
  body: string
  target_accounts: number[]
  scheduled_at?: string | null
  timezone?: string | null
  ai_prompt?: string | null
}

/** Ensure every target account belongs to the workspace (IDOR guard). */
async function assertOwnedAccounts(workspaceId: number, ids: number[]): Promise<number[]> {
  const unique = [...new Set(ids.map((id) => Number(id)))]
  const owned = await prisma.socialMediaAccount.findMany({
    where: { workspace_id: workspaceId, id: { in: unique } },
    select: { id: true },
  })
  if (owned.length !== unique.length) {
    throw new HttpError(422, "One or more selected accounts do not belong to your workspace.", {
      errors: { target_accounts: ["One or more selected accounts do not belong to your workspace."] },
    })
  }
  return unique
}

function assertFutureSchedule(scheduledAt?: string | null): void {
  if (scheduledAt && new Date(scheduledAt).getTime() < Date.now() - 30_000) {
    throw new HttpError(422, "The scheduled time must be in the future.", {
      errors: { scheduled_at: ["The scheduled time must be in the future."] },
    })
  }
}

export async function createPost(workspaceId: number, data: PostInput) {
  await enforceLimit(workspaceId, "social_posts_per_month", "social_posts")
  const targets = await assertOwnedAccounts(workspaceId, data.target_accounts)
  assertFutureSchedule(data.scheduled_at)

  const mediaUrls = (data.media_urls ?? []).filter((v) => v && v.trim() !== "")
  const scheduledAt = data.scheduled_at ? new Date(data.scheduled_at) : null

  const post = await prisma.socialMediaPost.create({
    data: {
      workspace_id: workspaceId,
      title: data.title ?? null,
      body: data.body,
      media_urls: mediaUrls as unknown as Prisma.InputJsonValue,
      target_accounts: targets as unknown as Prisma.InputJsonValue,
      timezone: data.timezone ?? null,
      scheduled_at: scheduledAt,
      status: scheduledAt ? "scheduled" : "draft",
    },
  })

  // Create per-account link rows for the post.
  await prisma.socialMediaPostAccount.createMany({
    data: targets.map((id) => ({ post_id: post.id, social_account_id: id })),
    skipDuplicates: true,
  })

  // Usage is metered by the publisher on a successful publish only — the
  // `limit:` middleware merely checks (SocialPublisher.php:117-119).

  // No schedule → mark publishing and enqueue the real publish job.
  if (!scheduledAt) {
    const publishing = await prisma.socialMediaPost.update({
      where: { id: post.id },
      data: { status: "publishing" },
    })
    await dispatch(QUEUES.social, "publish", { postId: post.id })
    return publishing
  }

  return post
}

/**
 * Bulk-create up to 14 posts from the AI planner (SocialPostController@bulkStore).
 * Every post is created in a single transaction; scheduled posts wait for the
 * dispatch-scheduled-posts task, drafts stay drafts.
 */
export async function bulkCreatePosts(
  workspaceId: number,
  posts: BulkPostInput[]
): Promise<{ created: number; post_ids: number[] }> {
  if (posts.length === 0 || posts.length > 14) {
    throw new HttpError(422, "You can create between 1 and 14 posts at a time.")
  }
  await enforceLimit(workspaceId, "social_posts_per_month", "social_posts")

  // Validate every referenced account belongs to this workspace.
  const allIds = [...new Set(posts.flatMap((p) => p.target_accounts.map((id) => Number(id))))]
  const owned = await prisma.socialMediaAccount.count({
    where: { workspace_id: workspaceId, id: { in: allIds } },
  })
  if (owned !== allIds.length) {
    throw new HttpError(403, "One or more accounts do not belong to your workspace.", {
      errors: { posts: ["One or more accounts do not belong to your workspace."] },
    })
  }

  const nowPlusMinute = Date.now() + 60_000
  posts.forEach((p, i) => {
    if (p.scheduled_at && new Date(p.scheduled_at).getTime() < nowPlusMinute) {
      throw new HttpError(422, "Must be at least 1 minute in the future.", {
        errors: { [`posts.${i}.scheduled_at`]: ["Must be at least 1 minute in the future."] },
      })
    }
  })

  const created = await prisma.$transaction(async (tx) => {
    const ids: number[] = []
    for (const p of posts) {
      const scheduledAt = p.scheduled_at ? new Date(p.scheduled_at) : null
      const targets = p.target_accounts.map((id) => Number(id))
      const row = await tx.socialMediaPost.create({
        data: {
          workspace_id: workspaceId,
          title: p.title ?? null,
          body: p.body,
          media_urls: [] as unknown as Prisma.InputJsonValue,
          target_accounts: targets as unknown as Prisma.InputJsonValue,
          scheduled_at: scheduledAt,
          timezone: p.timezone ?? "UTC",
          status: scheduledAt ? "scheduled" : "draft",
          ai_generated: true,
          ai_prompt: p.ai_prompt ?? null,
        },
      })
      await tx.socialMediaPostAccount.createMany({
        data: targets.map((id) => ({ post_id: row.id, social_account_id: id })),
        skipDuplicates: true,
      })
      ids.push(row.id)
    }
    return ids
  })

  return { created: created.length, post_ids: created }
}

export async function updatePost(workspaceId: number, postId: number, data: PostInput) {
  const post = await findPost(workspaceId, postId)
  if (post.status === "publishing" || post.status === "published") {
    throw new HttpError(403, "Cannot edit a post that is already published or being published.")
  }

  const targets = await assertOwnedAccounts(workspaceId, data.target_accounts)
  assertFutureSchedule(data.scheduled_at)

  const mediaUrls = (data.media_urls ?? []).filter((v) => v && v.trim() !== "")
  const scheduledAt = data.scheduled_at ? new Date(data.scheduled_at) : null

  const updated = await prisma.socialMediaPost.update({
    where: { id: post.id },
    data: {
      title: data.title ?? null,
      body: data.body,
      media_urls: mediaUrls as unknown as Prisma.InputJsonValue,
      target_accounts: targets as unknown as Prisma.InputJsonValue,
      timezone: data.timezone ?? null,
      scheduled_at: scheduledAt,
      status: scheduledAt ? "scheduled" : "draft",
    },
  })

  // Re-sync per-account link rows to the new target set.
  await prisma.socialMediaPostAccount.deleteMany({
    where: { post_id: post.id, social_account_id: { notIn: targets } },
  })
  await prisma.socialMediaPostAccount.createMany({
    data: targets.map((id) => ({ post_id: post.id, social_account_id: id })),
    skipDuplicates: true,
  })

  return updated
}

export async function findPost(workspaceId: number, postId: number): Promise<SocialMediaPost> {
  const post = await prisma.socialMediaPost.findFirst({
    where: { id: postId, workspace_id: workspaceId },
  })
  if (!post) throw new HttpError(404, "Post not found.")
  return post
}

export interface ListPostsParams {
  status?: string
  network?: string
  page?: number
  perPage?: number
}

export async function listPosts(workspaceId: number, params: ListPostsParams) {
  const page = Math.max(1, params.page ?? 1)
  const perPage = Math.min(100, Math.max(1, params.perPage ?? 20))

  const where: Prisma.SocialMediaPostWhereInput = { workspace_id: workspaceId }
  if (params.status && POST_STATUSES.includes(params.status)) where.status = params.status as never

  // Filter by network → posts targeting any ACTIVE account of that network.
  // A network with no active accounts applies no filter (SocialPostController@index).
  if (params.network) {
    const ids = await activeNetworkAccountIds(workspaceId, params.network)
    if (ids.length > 0) where.AND = [targetsAnyAccount(ids)]
  }

  const [total, data] = await Promise.all([
    prisma.socialMediaPost.count({ where }),
    prisma.socialMediaPost.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return { data, total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) }
}

async function activeNetworkAccountIds(workspaceId: number, network: string): Promise<number[]> {
  if (!(SOCIAL_NETWORKS as readonly string[]).includes(network)) return []
  const rows = await prisma.socialMediaAccount.findMany({
    where: { workspace_id: workspaceId, active: true, network: network as never },
    select: { id: true },
  })
  return rows.map((a) => a.id)
}

/**
 * `target_accounts` JSON contains any of the ids — as int or string, like
 * Laravel's paired orWhereJsonContains — or a link row exists for it.
 */
function targetsAnyAccount(ids: number[]): Prisma.SocialMediaPostWhereInput {
  return {
    OR: [
      ...ids.flatMap((id) => [
        { target_accounts: { array_contains: id } },
        { target_accounts: { array_contains: String(id) } },
      ]),
      { accountTargets: { some: { social_account_id: { in: ids } } } },
    ],
  }
}

export interface CalendarFilters {
  status?: string | null
  account_id?: number | null
  network?: string | null
}

const POST_STATUSES = ["draft", "scheduled", "publishing", "published", "failed"]

/**
 * Posts with a scheduled_at inside [start, end] — for the calendar view, with
 * the status / profile / network filters of SocialPostController@calendar.
 */
export async function listScheduledBetween(
  workspaceId: number,
  start: Date,
  end: Date,
  filters: CalendarFilters = {}
) {
  const and: Prisma.SocialMediaPostWhereInput[] = []
  if (filters.account_id) and.push(targetsAnyAccount([filters.account_id]))
  if (filters.network) {
    const ids = await activeNetworkAccountIds(workspaceId, filters.network)
    if (ids.length > 0) and.push(targetsAnyAccount(ids))
  }

  return prisma.socialMediaPost.findMany({
    where: {
      workspace_id: workspaceId,
      scheduled_at: { gte: start, lte: end, not: null },
      ...(filters.status && POST_STATUSES.includes(filters.status)
        ? { status: filters.status as never }
        : {}),
      ...(and.length > 0 ? { AND: and } : {}),
    },
    orderBy: { scheduled_at: "asc" },
    select: {
      id: true,
      title: true,
      body: true,
      status: true,
      scheduled_at: true,
      timezone: true,
      target_accounts: true,
    },
  })
}

export async function deletePost(workspaceId: number, postId: number) {
  const post = await findPost(workspaceId, postId)
  if (post.status === "publishing") {
    throw new HttpError(422, "Cannot delete a post that is currently being published.")
  }
  await prisma.socialMediaPost.delete({ where: { id: post.id } })
}

/**
 * Publish a post now — mirrors SocialPostController@publishNow: clears any
 * schedule, flips status to `publishing`, and enqueues the real publish job on
 * the `social` queue. The worker (publisher.publishPost) does the network work.
 */
export async function publishPost(workspaceId: number, postId: number): Promise<SocialMediaPost> {
  const post = await findPost(workspaceId, postId)
  if (post.status === "publishing") {
    throw new HttpError(422, "Post is already being published.")
  }
  if (post.status === "published") {
    throw new HttpError(422, "Post is already published.")
  }

  const updated = await prisma.socialMediaPost.update({
    where: { id: post.id },
    data: { status: "publishing", scheduled_at: null },
  })

  await dispatch(QUEUES.social, "publish", { postId: post.id })

  return updated
}

/**
 * Cancel a scheduled post, moving it back to draft
 * (SocialPostController@cancel). Only scheduled posts may be cancelled.
 */
export async function cancelPost(workspaceId: number, postId: number): Promise<SocialMediaPost> {
  const post = await findPost(workspaceId, postId)
  if (post.status !== "scheduled") {
    throw new HttpError(422, "Only scheduled posts can be cancelled.")
  }
  return prisma.socialMediaPost.update({
    where: { id: post.id },
    data: { status: "draft", scheduled_at: null },
  })
}
