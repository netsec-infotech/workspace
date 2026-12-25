import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { effectiveSubscription } from "@/modules/billing/service"
import { getGateway } from "@/modules/billing/registry"

/**
 * DELETE /api/app/billing/subscription — cancel the active subscription.
 * PATCH  /api/app/billing/subscription — change plan (upgrade/downgrade).
 * Ports Client\SubscriptionController::destroy + changePlan.
 */

export const DELETE = handler(async () => {
  const user = await requireUser()
  guardDemo()

  const effective = await effectiveSubscription(user)
  if (!effective || effective.kind !== "user") {
    return fail("Subscription is managed by your organization.", 422)
  }
  const sub = effective.subscription
  if (!["active", "trialing"].includes(sub.status)) {
    return fail("No active subscription to cancel.", 422)
  }

  const gateway = await getGateway(sub.gateway ?? "stripe")
  if (!gateway || !(await gateway.cancel(sub))) {
    return fail("Could not cancel subscription. Please contact support.", 422)
  }
  return ok({ message: "Your subscription has been cancelled." })
})

const changeSchema = z.object({
  plan_id: z.coerce.number().int().positive(),
  billing_cycle: z.enum(["month", "year"]),
})

export const PATCH = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, changeSchema)

  const effective = await effectiveSubscription(user)
  if (!effective || effective.kind !== "user") {
    return fail("Subscription is managed by your organization.", 422)
  }
  const sub = effective.subscription
  if (!["active", "trialing"].includes(sub.status)) {
    return fail("No active subscription to change.", 422)
  }

  const newPlan = await prisma.plan.findFirst({ where: { id: body.plan_id, enabled: true } })
  if (!newPlan) return fail("Plan not found.", 404)

  if (newPlan.id === sub.plan_id && body.billing_cycle === sub.billing_cycle) {
    return fail("You are already on this plan and billing cycle.", 422)
  }

  const gateway = await getGateway(sub.gateway ?? "stripe")
  if (!gateway) return fail("Billing gateway not configured.", 422)

  const result = await gateway.changePlan(sub, newPlan, body.billing_cycle)
  if (!result.ok) return fail(result.error ?? "Could not change plan.", 422)

  return ok({ message: "Your plan has been updated." })
})
