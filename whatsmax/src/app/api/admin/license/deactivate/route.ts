import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { deactivate } from "@/modules/license/license-manager"

/** POST /api/admin/license/deactivate */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const result = await deactivate()
  await logAdmin(admin, "license.deactivated", {}, req)
  return ok(result)
})
