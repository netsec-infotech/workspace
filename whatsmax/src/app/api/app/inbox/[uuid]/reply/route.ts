import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
import { replySchema } from "@/modules/inbox/schemas"
import { sendReply } from "@/modules/inbox/services/inbox-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const input = await parseBody(req, replySchema)
  // routes/web.php: ->middleware('limit:whatsapp_messages_per_month,whatsapp_messages')
  await enforceLimit(workspaceId, "whatsapp_messages_per_month", "whatsapp_messages")
  const result = await sendReply(workspaceId, uuid, user.id, input)
  return ok(result)
})
