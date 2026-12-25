import { z } from "zod"

export const couponSchema = z.object({
  code: z.string().min(1).max(64),
  kind: z.enum(["percent", "fixed"]),
  amount: z.coerce.number().int().min(0),
  duration: z.enum(["once", "forever", "repeating"]),
  duration_in_months: z.coerce.number().int().min(1).nullable().optional(),
  // CouponController: applies_to_plan_ids nullable array of integers; honoured at
  // checkout by modules/billing/service.ts.
  applies_to_plan_ids: z.array(z.coerce.number().int().positive()).nullable().optional(),
  max_redemptions: z.coerce.number().int().min(1).nullable().optional(),
  expires_at: z.string().nullable().optional(),
  enabled: z.boolean().default(true),
})

export type CouponInput = z.infer<typeof couponSchema>

export const COUPONS_PER_PAGE = 25

/** Normalised JSON value for `applies_to_plan_ids` (empty → null = every plan). */
export function planIdsJson(ids: number[] | null | undefined): number[] | null {
  const list = [...new Set((ids ?? []).filter((n) => Number.isInteger(n) && n > 0))]
  return list.length ? list : null
}
