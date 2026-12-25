import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

/**
 * GET /api/admin/subscriptions/user-search?q= — user picker for the manual
 * subscription form. Port of SubscriptionController::userSearch.
 */
const querySchema = z.object({ q: z.string().optional() })

export const GET = handler(async (req) => {
  await requirePermission("manage_subscriptions")

  const q = (parseQuery(req, querySchema).q ?? "").trim()
  if (q.length < 2) return ok({ users: [] })

  const users = await prisma.user.findMany({
    where: { OR: [{ name: { contains: q } }, { email: { contains: q } }] },
    orderBy: { name: "asc" },
    take: 8,
    select: { id: true, name: true, email: true },
  })

  return ok({ users })
})
