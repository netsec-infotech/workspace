import { handler, ok, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { retryFailedJob } from "@/lib/queue"

/**
 * POST /api/admin/queue/[id]/retry — re-queue one failed job.
 * Port of QueueController@retryFailed. `id` is "<queue>:<jobId>".
 */

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_settings")
  guardDemo()
  const { id } = await ctx.params

  if (!(await retryFailedJob(decodeURIComponent(id)))) {
    throw notFound("Failed job not found.")
  }
  return ok({ message: "Job queued for retry." })
})
