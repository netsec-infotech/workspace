import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { flushFailedJobs } from "@/lib/queue"

/** POST /api/admin/queue/flush — port of QueueController@flushFailed. */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const count = await flushFailedJobs()
  await logAdmin(admin, "queue.flushed", { meta: { deleted: count } }, req)
  return ok({ deleted: count, message: `${count} failed job(s) deleted.` })
})
