import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { getConversation } from "@/modules/inbox/services/inbox-service"
import { listConversationActivities } from "@/modules/inbox/services/activity"

type Ctx = { params: Promise<{ uuid: string }> }

/** GET — conversation activity trail (mirrors ConversationActivityController@index). */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)
  return ok(await listConversationActivities(conversation.id))
})
