import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { mergePlanLimits } from "@/config/plan-limits"
import type { Prisma } from "@prisma/client"
import { planCreateSchema, mapPlanToData, slugify, assertPlanRules } from "../schema"

type Ctx = { params: Promise<{ id: string }> }

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Plan")
  const existing = await prisma.plan.findUnique({ where: { id } })
  if (!existing) throw notFound("Plan not found.")

  const body = await parseBody(req, planCreateSchema)
  const slug = body.slug?.trim() || slugify(body.name)
  await assertPlanRules(body, slug, id)

  // Merge, don't overwrite: limits the form does not send must survive an edit
  // (they are enforced by enforceLimit()).
  const limits = mergePlanLimits(existing.limits, body.limits)

  const plan = await prisma.plan.update({
    where: { id },
    data: {
      ...mapPlanToData(body),
      slug,
      limits: (limits ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  })
  await logAdmin(admin, "plan.updated", { type: "Plan", id, meta: { name: plan.name } }, req)
  return ok(plan)
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("delete_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Plan")
  const existing = await prisma.plan.findUnique({ where: { id } })
  if (!existing) throw notFound("Plan not found.")

  await prisma.plan.delete({ where: { id } })
  await logAdmin(admin, "plan.deleted", { meta: { id, name: existing.name } }, req)
  return noContent()
})
