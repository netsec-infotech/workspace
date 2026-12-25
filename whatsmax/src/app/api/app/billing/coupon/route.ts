import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { validateCoupon } from "@/modules/billing/service"

/**
 * POST /api/app/billing/coupon — validate a coupon code for a plan.
 * Ports Client\SubscriptionController::couponCheck.
 */

const bodySchema = z.object({
  code: z.string().min(1).max(64),
  plan_id: z.coerce.number().int().positive().optional(),
  price_cents: z.coerce.number().int().nonnegative().optional(),
})

export const POST = handler(async (req) => {
  await requireUser()
  const body = await parseBody(req, bodySchema)
  const result = await validateCoupon(body.code, body.plan_id ?? null, body.price_cents ?? null)
  return ok(result)
})
