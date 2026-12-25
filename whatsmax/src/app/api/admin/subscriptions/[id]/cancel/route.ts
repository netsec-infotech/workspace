import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_subscriptions")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Subscription")
  const subscription = await prisma.subscription.findUnique({ where: { id } })
  if (!subscription) throw notFound("Subscription not found.")

  const updated = await prisma.subscription.update({
    where: { id },
    data: { status: "canceled", ends_at: new Date() },
  })

  await logAdmin(admin, "subscription.cancelled", { type: "Subscription", id, meta: { status: updated.status } }, req)
  return ok({ id: updated.id, status: updated.status, ends_at: updated.ends_at?.toISOString() ?? null })
})
