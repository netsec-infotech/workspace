import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { effectiveSubscription } from "@/modules/billing/service"
import { iso } from "../_lib/resources"
import { v1Handler } from "../_lib/http"

/** GET /api/v1/subscription — the token user's effective subscription. */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  const effective = await effectiveSubscription(user)

  if (!effective) return ok({ data: null })

  const { plan } = effective

  if (effective.kind === "user") {
    const sub = effective.subscription
    return ok({
      data: {
        plan: { id: plan.id, name: plan.name, slug: plan.slug },
        billing_cycle: sub.billing_cycle ?? null,
        status: sub.status,
        renews_at: iso(sub.renews_at),
        ends_at: iso(sub.ends_at),
        gateway: sub.gateway,
        managed_by_admin: false,
      },
    })
  }

  const sub = effective.subscription
  return ok({
    data: {
      plan: { id: plan.id, name: plan.name, slug: plan.slug },
      billing_cycle: null,
      status: sub.status,
      renews_at: null,
      ends_at: iso(sub.ends_at),
      gateway: null,
      managed_by_admin: true,
    },
  })
})
