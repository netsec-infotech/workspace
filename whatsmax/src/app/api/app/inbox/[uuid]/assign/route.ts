import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { assignSchema } from "@/modules/inbox/schemas"
import { assignConversation } from "@/modules/inbox/services/inbox-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const { user_id } = await parseBody(req, assignSchema)
  const assignee = await assignConversation(workspaceId, uuid, user_id, user.id)
  return ok({ assigned_to: assignee ? { id: assignee.id, name: assignee.name } : null })
})
