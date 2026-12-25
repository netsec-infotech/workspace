import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { typingSchema } from "@/modules/inbox/schemas"
import { broadcast, CHANNELS } from "@/lib/pusher"
import { getConversation } from "@/modules/inbox/services/inbox-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  // Authorise the conversation first (InboxController@typing) — otherwise any
  // signed-in user could push typing blips into another tenant's thread.
  await getConversation(workspaceId, uuid)
  const { is_typing } = await parseBody(req, typingSchema)
  await broadcast(CHANNELS.conversation(uuid), "typing", {
    user_id: user.id,
    user_name: user.name,
    is_typing,
  })
  return ok({ ok: true })
})
