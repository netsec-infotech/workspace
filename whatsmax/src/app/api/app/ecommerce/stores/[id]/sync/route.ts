import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { syncStore } from "@/modules/ecommerce/services/ecommerce-service"

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const store = await prisma.ecommerceStore.findFirst({
    where: { uuid: id, workspace_id: workspaceId },
  })
  if (!store) throw notFound("Store not found.")
  await syncStore(store)
  return ok({ message: "Customer & product sync started." })
})
