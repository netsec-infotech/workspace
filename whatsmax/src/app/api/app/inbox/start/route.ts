import { handler, parseBody, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { startSchema } from "@/modules/inbox/schemas"
import { startConversation } from "@/modules/inbox/services/inbox-service"

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const input = await parseBody(req, startSchema)
  const conversation = await startConversation(workspaceId, user.id, input)
  return created({ uuid: conversation.uuid })
})
