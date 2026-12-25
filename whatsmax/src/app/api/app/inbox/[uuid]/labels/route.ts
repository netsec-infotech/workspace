import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { attachLabelSchema } from "@/modules/inbox/schemas"
import { getConversation } from "@/modules/inbox/services/inbox-service"
import { logConversationActivity } from "@/modules/inbox/services/activity"

type Ctx = { params: Promise<{ uuid: string }> }

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)
  const { label_id } = await parseBody(req, attachLabelSchema)

  const label = await prisma.inboxLabel.findFirst({
    where: { id: label_id, workspace_id: workspaceId },
  })
  if (!label) throw notFound("Label not found.")

  // syncWithoutDetaching: only a real attach is logged (LabelController@attach).
  const existing = await prisma.inboxLabelConversation.findUnique({
    where: { label_id_conversation_id: { label_id, conversation_id: conversation.id } },
  })
  if (!existing) {
    await prisma.inboxLabelConversation.upsert({
      where: { label_id_conversation_id: { label_id, conversation_id: conversation.id } },
      create: { label_id, conversation_id: conversation.id },
      update: {},
    })
    await logConversationActivity(conversation, "label_added", { label: label.name }, user.id)
  }
  return ok({ ok: true, label: { id: label.id, name: label.name, color: label.color } })
})
