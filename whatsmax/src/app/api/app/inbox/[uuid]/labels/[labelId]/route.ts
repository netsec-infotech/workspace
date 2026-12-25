import { handler, noContent, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { getConversation } from "@/modules/inbox/services/inbox-service"
import { logConversationActivity } from "@/modules/inbox/services/activity"

type Ctx = { params: Promise<{ uuid: string; labelId: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid, labelId } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)
  const id = numericParam(labelId, "Label")
  const removed = await prisma.inboxLabelConversation.deleteMany({
    where: { conversation_id: conversation.id, label_id: id },
  })
  if (removed.count > 0) {
    // LabelController@detach logs only when a pivot row was actually removed.
    const label = await prisma.inboxLabel.findFirst({
      where: { id, workspace_id: workspaceId },
      select: { name: true },
    })
    await logConversationActivity(
      conversation,
      "label_removed",
      { label: label?.name ?? null },
      user.id
    )
  }
  return noContent()
})
