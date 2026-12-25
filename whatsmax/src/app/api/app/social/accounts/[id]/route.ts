import { handler, noContent, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { disconnectAccount } from "@/modules/social/services/social-service"

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  await disconnectAccount(workspaceId, numericParam(id, "Social account"))
  return noContent()
})
