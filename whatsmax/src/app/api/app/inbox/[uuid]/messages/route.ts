import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { getConversation, getMessagesPage } from "@/modules/inbox/services/inbox-service"
import { maskMessage } from "@/lib/demo"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * GET — one page of thread messages, oldest → newest.
 *   ?before=<id>  older page (load-more / scroll up)
 *   ?after=<id>   messages newer than <id> (polling fallback when realtime is off)
 * No cursor returns the newest page.
 */
export const GET = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)

  const sp = new URL(req.url).searchParams
  const num = (key: string) => {
    const n = Number(sp.get(key))
    return Number.isInteger(n) && n > 0 ? n : null
  }
  const { messages, hasMore } = await getMessagesPage(conversation.id, {
    beforeId: num("before"),
    afterId: num("after"),
    limit: num("limit") ?? undefined,
  })
  return ok({ data: messages.map((m) => maskMessage(m)), has_more: hasMore })
})
