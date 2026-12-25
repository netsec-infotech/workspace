import { handler, ok, noContent, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { removeFailedJob } from "@/lib/queue"

/**
 * DELETE /api/admin/queue/[id] — drop one failed job.
 * Port of QueueController@deleteFailed. `id` is "<queue>:<jobId>".
 */

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_settings")
  guardDemo()
  const { id } = await ctx.params

  if (!(await removeFailedJob(decodeURIComponent(id)))) {
    throw notFound("Failed job not found.")
  }
  return noContent()
})

/** Kept so a client that cannot send DELETE can still remove a job. */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_settings")
  guardDemo()
  const { id } = await ctx.params

  if (!(await removeFailedJob(decodeURIComponent(id)))) {
    throw notFound("Failed job not found.")
  }
  return ok({ deleted: true })
})
