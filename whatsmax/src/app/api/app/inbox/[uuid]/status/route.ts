import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { statusSchema } from "@/modules/inbox/schemas"
import { updateConversationStatus } from "@/modules/inbox/services/inbox-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const { status } = await parseBody(req, statusSchema)
  await updateConversationStatus(workspaceId, uuid, status, user.id)
  return ok({ status })
})
