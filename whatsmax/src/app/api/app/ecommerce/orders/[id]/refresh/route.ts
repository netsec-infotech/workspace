import { prisma } from "@/lib/db"
import { handler, ok, fail, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { refreshOrder } from "@/modules/ecommerce/services/order-actions"

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Order")

  const order = await prisma.ecommerceOrder.findFirst({ where: { id, workspace_id: workspaceId } })
  if (!order) throw notFound("Order not found.")

  const store = await prisma.ecommerceStore.findUnique({ where: { id: order.store_id } })
  if (!store) return fail("Store not found.", 404)

  const result = await refreshOrder(order, store)
  if (!result.ok) return fail(result.message, 422)
  return ok({ message: result.message })
})
