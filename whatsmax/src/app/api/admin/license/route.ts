import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { status } from "@/modules/license/license-manager"

/** GET /api/admin/license — current license status. */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  return ok(await status())
})
