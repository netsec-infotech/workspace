import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { collectAiStats } from "@/modules/ai/services/admin-stats"

/** GET /api/admin/ai — `permission:view_settings` (routes/admin.php:188). */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  return ok(await collectAiStats())
})
