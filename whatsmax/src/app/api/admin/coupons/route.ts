import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, parseQuery, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { couponSchema, planIdsJson, COUPONS_PER_PAGE } from "./schema"

const querySchema = z.object({ page: z.coerce.number().int().min(1).optional() })

/** CouponController@index: newest first, 25 per page. */
export const GET = handler(async (req) => {
  await requirePermission("view_plans")
  const page = parseQuery(req, querySchema).page ?? 1

  const [total, coupons] = await Promise.all([
    prisma.coupon.count(),
    prisma.coupon.findMany({
      orderBy: { created_at: "desc" },
      skip: (page - 1) * COUPONS_PER_PAGE,
      take: COUPONS_PER_PAGE,
    }),
  ])
  return ok({
    data: coupons,
    total,
    page,
    perPage: COUPONS_PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / COUPONS_PER_PAGE)),
  })
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("create_plans")
  guardDemo()

  const body = await parseBody(req, couponSchema)
  if (await prisma.coupon.findFirst({ where: { code: body.code }, select: { id: true } })) {
    return fail("Validation failed.", 422, { errors: { code: ["The code has already been taken."] } })
  }
  const coupon = await prisma.coupon.create({
    data: {
      code: body.code,
      kind: body.kind,
      amount: body.amount,
      duration: body.duration,
      duration_in_months:
        body.duration === "repeating" ? (body.duration_in_months ?? null) : null,
      applies_to_plan_ids: (planIdsJson(body.applies_to_plan_ids) ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
      max_redemptions: body.max_redemptions ?? null,
      expires_at: body.expires_at ? new Date(body.expires_at) : null,
      enabled: body.enabled,
    },
  })
  await logAdmin(admin, "coupon.created", { type: "Coupon", id: coupon.id, meta: { code: coupon.code } }, req)
  return created(coupon)
})
