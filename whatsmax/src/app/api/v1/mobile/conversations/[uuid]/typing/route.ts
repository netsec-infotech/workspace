import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { broadcast, CHANNELS } from "@/lib/pusher"
import { getConversation } from "@/modules/inbox/services/inbox-service"
import { mobileTypingSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** POST /api/v1/mobile/conversations/{uuid}/typing — broadcast a typing indicator. */
export const POST = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const data = await parseInput(req, mobileTypingSchema)

  const conversation = await getConversation(workspaceId, uuid).catch(() => null)
  if (!conversation) throw abortError(404, "Conversation not found.")

  await broadcast(CHANNELS.conversation(uuid), "typing", {
    conversation_uuid: uuid,
    user: { id: user.id, name: user.name },
    is_typing: data.is_typing,
  })
  return ok({ ok: true })
})
