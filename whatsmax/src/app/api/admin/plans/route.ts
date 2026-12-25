import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { planCreateSchema, mapPlanToData, slugify, assertPlanRules } from "./schema"

export const GET = handler(async () => {
  await requirePermission("view_plans")

  const plans = await prisma.plan.findMany({
    orderBy: [{ sort_order: "asc" }, { id: "asc" }],
  })
  return ok(plans)
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("create_plans")
  guardDemo()

  const body = await parseBody(req, planCreateSchema)
  const slug = body.slug?.trim() || slugify(body.name)
  await assertPlanRules(body, slug)

  const max = await prisma.plan.aggregate({ _max: { sort_order: true } })
  const sortOrder = (max._max.sort_order ?? 0) + 1

  const plan = await prisma.plan.create({
    data: { ...mapPlanToData(body), slug, sort_order: sortOrder },
  })
  await logAdmin(admin, "plan.created", { type: "Plan", id: plan.id, meta: { name: plan.name, slug: plan.slug } }, req)
  return created(plan)
})
