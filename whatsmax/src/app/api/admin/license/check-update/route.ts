import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { checkUpdate } from "@/modules/license/license-manager"

/** POST /api/admin/license/check-update */
export const POST = handler(async () => {
  await requirePermission("view_settings")
  return ok(await checkUpdate())
})
