import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { mobileLabelSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** POST /api/v1/mobile/conversations/{uuid}/labels — attach a label. */
export const POST = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const data = await parseInput(req, mobileLabelSchema)

  const conversation = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!conversation) throw abortError(404, "Conversation not found.")

  const label = await prisma.inboxLabel.findFirst({
    where: { id: data.label_id, workspace_id: workspaceId },
  })
  if (!label) throw abortError(404, "Label not found.")

  await prisma.inboxLabelConversation.upsert({
    where: { label_id_conversation_id: { label_id: label.id, conversation_id: conversation.id } },
    create: { label_id: label.id, conversation_id: conversation.id },
    update: {},
  })

  return ok({ ok: true })
})
