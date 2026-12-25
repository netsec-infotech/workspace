import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { applyUpdate } from "./_updater"

/**
 * POST /api/admin/license/apply-update — download + apply the available product
 * update. Port of LicenseController::applyUpdate. Long-running.
 */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const result = await applyUpdate()
  await logAdmin(admin, result.ok ? "license.update_applied" : "license.update_failed", { meta: { version: result.version ?? null, message: result.message } }, req)
  return ok(result, { status: result.ok ? 200 : 422 })
})
