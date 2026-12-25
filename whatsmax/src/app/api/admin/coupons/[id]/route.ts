import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { couponSchema, planIdsJson } from "../schema"

type Ctx = { params: Promise<{ id: string }> }

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("create_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Coupon")
  const existing = await prisma.coupon.findUnique({ where: { id } })
  if (!existing) throw notFound("Coupon not found.")

  const body = await parseBody(req, couponSchema)
  if (await prisma.coupon.findFirst({ where: { code: body.code, id: { not: id } }, select: { id: true } })) {
    return fail("Validation failed.", 422, { errors: { code: ["The code has already been taken."] } })
  }
  const coupon = await prisma.coupon.update({
    where: { id },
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
  await logAdmin(admin, "coupon.updated", { type: "Coupon", id, meta: { code: coupon.code } }, req)
  return ok(coupon)
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("delete_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Coupon")
  const existing = await prisma.coupon.findUnique({ where: { id } })
  if (!existing) throw notFound("Coupon not found.")

  await prisma.coupon.delete({ where: { id } })
  await logAdmin(admin, "coupon.deleted", { meta: { id, code: existing.code } }, req)
  return noContent()
})
