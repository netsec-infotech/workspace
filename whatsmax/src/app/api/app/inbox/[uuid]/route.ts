import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { getThread } from "@/modules/inbox/services/inbox-service"
import { maskContact, maskMessage } from "@/lib/demo"

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const thread = await getThread(workspaceId, uuid)
  return ok({
    ...thread,
    conversation: {
      ...thread.conversation,
      contact: thread.conversation.contact ? maskContact(thread.conversation.contact) : null,
    },
    messages: thread.messages.map((m) => maskMessage(m)),
  })
})
