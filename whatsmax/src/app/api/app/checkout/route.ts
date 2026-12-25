import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { getGateway, GATEWAY_KEYS } from "@/modules/billing/registry"

/**
 * POST /api/app/checkout — start checkout for a plan with the chosen gateway and
 * billing cycle. Ports CheckoutController::store. Returns { url } to redirect to
 * the gateway's hosted checkout, or { checkout } for SDK-driven flows.
 */

const bodySchema = z.object({
  plan_id: z.coerce.number().int().positive(),
  billing_cycle: z.enum(["month", "year"]),
  gateway: z.enum(GATEWAY_KEYS as [string, ...string[]]),
  // No coupon here: CheckoutController::store takes plan_id / billing_cycle /
  // gateway only. Coupons are validated for display in the change-plan modal
  // (couponCheck) and never applied by a gateway.
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, bodySchema)

  const plan = await prisma.plan.findFirst({ where: { id: body.plan_id, enabled: true } })
  if (!plan) return fail("Plan not found.", 404)

  const gateway = await getGateway(body.gateway)
  if (!gateway || !gateway.isConfigured()) {
    return fail("That payment gateway is not configured.", 422)
  }

  const result = await gateway.createCheckout(user, plan, body.billing_cycle)
  if (result.error) return fail(result.error, 422)
  if (result.url) return ok({ url: result.url })
  // SDK-driven gateways (Cashfree) — the client renders /app/checkout/sdk.
  if (result.checkout) {
    return ok({ checkout: result.checkout, gateway: body.gateway, plan_name: plan.name })
  }

  return fail("Checkout could not be started.", 422)
})
