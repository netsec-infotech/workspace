import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { handoverSchema } from "@/modules/inbox/schemas"
import { handoverConversation } from "@/modules/inbox/services/inbox-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const { mode } = await parseBody(req, handoverSchema)
  const assigned = await handoverConversation(workspaceId, uuid, mode, user.id)
  return ok({ ok: true, assigned_to: assigned })
})
