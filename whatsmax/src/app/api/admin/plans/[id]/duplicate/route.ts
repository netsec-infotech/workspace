import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import type { Prisma } from "@prisma/client"

/**
 * POST /api/admin/plans/[id]/duplicate — clone a plan (name " (Copy)", a fresh
 * unique slug, appended sort_order). Port of PlanController::duplicate.
 */
type Ctx = { params: Promise<{ id: string }> }

function randomSuffix(len = 4): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
  let s = ""
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

export const POST = handler(async (_req, ctx: Ctx) => {
  await requirePermission("create_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Plan")
  const plan = await prisma.plan.findUnique({ where: { id } })
  if (!plan) throw notFound("Plan not found.")

  const max = await prisma.plan.aggregate({ _max: { sort_order: true } })
  const sortOrder = (max._max.sort_order ?? 0) + 1

  const data: Prisma.PlanCreateInput = {
    name: `${plan.name} (Copy)`,
    slug: `${plan.slug}-copy-${randomSuffix()}`,
    description: plan.description,
    price_cents: plan.price_cents,
    currency_code: plan.currency_code,
    interval: plan.interval,
    monthly_price_cents: plan.monthly_price_cents,
    yearly_price_cents: plan.yearly_price_cents,
    trial_days: plan.trial_days,
    stripe_monthly_id: plan.stripe_monthly_id,
    stripe_yearly_id: plan.stripe_yearly_id,
    paddle_monthly_id: plan.paddle_monthly_id,
    paddle_yearly_id: plan.paddle_yearly_id,
    features: (plan.features ?? undefined) as Prisma.InputJsonValue | undefined,
    limits: (plan.limits ?? undefined) as Prisma.InputJsonValue | undefined,
    featured: plan.featured,
    popular: plan.popular,
    white_label_enabled: plan.white_label_enabled,
    enabled: plan.enabled,
    sort_order: sortOrder,
  }

  const copy = await prisma.plan.create({ data })
  return ok({ plan: copy, openEditPlanId: copy.id })
})
