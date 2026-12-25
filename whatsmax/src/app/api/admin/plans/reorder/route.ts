import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"

/**
 * POST /api/admin/plans/reorder — persist a new plan ordering. `order` is the
 * array of plan ids in their desired order; each id's index becomes its
 * sort_order. Port of PlanController::reorder.
 */
const schema = z.object({
  order: z.array(z.coerce.number().int().positive()).min(1),
})

export const POST = handler(async (req) => {
  await requirePermission("update_plans")
  guardDemo()

  const { order } = await parseBody(req, schema)

  await prisma.$transaction(
    order.map((id, position) =>
      prisma.plan.update({ where: { id }, data: { sort_order: position } })
    )
  )

  return ok({ message: "Plans reordered.", order })
})
