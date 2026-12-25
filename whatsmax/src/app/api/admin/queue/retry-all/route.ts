import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { retryAllFailedJobs } from "@/lib/queue"

/** POST /api/admin/queue/retry-all — port of QueueController@retryAll. */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const count = await retryAllFailedJobs()
  await logAdmin(admin, "queue.retried_all", { meta: { retried: count } }, req)
  return ok({ retried: count, message: `${count} failed job(s) queued for retry.` })
})
