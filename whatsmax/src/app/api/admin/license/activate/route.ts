import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { activate, LICENSE_TYPES } from "@/modules/license/license-manager"

const schema = z.object({
  license_code: z.string().min(1),
  verify_type: z.enum(LICENSE_TYPES).optional(),
  client_name: z.string().max(255).optional(),
})

/** POST /api/admin/license/activate */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const body = await parseBody(req, schema)
  const result = await activate(
    body.license_code,
    body.client_name ?? "",
    body.verify_type ?? null
  )
  await logAdmin(admin, result.ok ? "license.activated" : "license.activation_failed", { meta: { message: result.message } }, req)
  return ok(result, { status: result.ok ? 200 : 422 })
})
