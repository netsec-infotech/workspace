import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { effectiveSubscription } from "@/modules/billing/service"
import { v1Handler } from "../_lib/http"

/** GET /api/v1/usage — plan name + key limits for the token user. */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  const effective = await effectiveSubscription(user)
  const plan = effective?.plan ?? null

  const limits = (plan?.limits ?? null) as Record<string, number | null> | null
  const limitValue = (k: string): number | null => {
    if (!limits || typeof limits !== "object") return null
    const v = limits[k]
    return v === undefined ? null : v
  }

  return ok({
    data: {
      plan_name: plan?.name ?? null,
      limits: plan
        ? {
            users: limitValue("users"),
            storage_gb: limitValue("storage_gb"),
          }
        : null,
    },
  })
})
