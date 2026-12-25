import { prisma } from "@/lib/db"
import { handler, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { testStore } from "@/modules/ecommerce/services/ecommerce-service"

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
  const result = await testStore(store)
  const body = {
    last_test_status: result.store.last_test_status,
    last_test_message: result.store.last_test_message,
  }
  // StoreController@test flashes the platform's message as an error on failure.
  if (!result.ok) return fail(result.message || "Connection test failed.", 422, body)
  return ok({ message: result.message, ...body })
})
