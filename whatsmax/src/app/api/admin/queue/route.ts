import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { QUEUES, listFailedJobs, type FailedJobRow } from "@/lib/queue"

export interface QueueStats {
  queues: string[]
  automation: { pending: number; running: number; waiting: number; failed: number; completed: number }
  campaigns: { draft: number; queued: number; sending: number; paused: number; completed: number; failed: number }
  ai: { ok: number; error: number; guardrail_trip: number }
  /** "Failed jobs" proxy — work that ended in a failed/error state. */
  failed_total: number
  /** "Pending jobs" proxy — work queued/running but not finished. */
  pending_total: number
}

/** Real counts pulled from prisma as a proxy for BullMQ job state. */
export async function collectQueueStats(): Promise<QueueStats> {
  const [autoGroups, campaignGroups, aiGroups] = await Promise.all([
    prisma.automationRun.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.campaign.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.aiRun.groupBy({ by: ["status"], _count: { _all: true } }),
  ])

  const count = (rows: { status: string; _count: { _all: number } }[], key: string) =>
    rows.find((r) => r.status === key)?._count._all ?? 0

  const automation = {
    pending: count(autoGroups, "pending"),
    running: count(autoGroups, "running"),
    waiting: count(autoGroups, "waiting"),
    failed: count(autoGroups, "failed"),
    completed: count(autoGroups, "completed"),
  }

  const campaigns = {
    draft: count(campaignGroups, "draft"),
    queued: count(campaignGroups, "queued"),
    sending: count(campaignGroups, "sending"),
    paused: count(campaignGroups, "paused"),
    completed: count(campaignGroups, "completed"),
    failed: count(campaignGroups, "failed"),
  }

  const ai = {
    ok: count(aiGroups, "ok"),
    error: count(aiGroups, "error"),
    guardrail_trip: count(aiGroups, "guardrail_trip"),
  }

  const failed_total = automation.failed + campaigns.failed + ai.error + ai.guardrail_trip
  const pending_total =
    automation.pending + automation.running + automation.waiting + campaigns.queued + campaigns.sending

  return {
    queues: Object.values(QUEUES),
    automation,
    campaigns,
    ai,
    failed_total,
    pending_total,
  }
}

/**
 * GET /api/admin/queue — stats plus the failed-job list (QueueController@index).
 * The list comes from BullMQ rather than Laravel's `failed_jobs` table.
 */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  const [stats, failedJobs] = await Promise.all([collectQueueStats(), listFailedJobs(100)])
  return ok({ ...stats, failed_jobs: failedJobs satisfies FailedJobRow[] })
})
