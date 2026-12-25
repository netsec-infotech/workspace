import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler, abortError, idParam } from "../../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string; labelId: string }> }

/** DELETE /api/v1/mobile/conversations/{uuid}/labels/{labelId} — detach a label. */
export const DELETE = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  guardDemo()
  const { uuid, labelId } = await ctx.params

  const conversation = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!conversation) throw abortError(404, "Conversation not found.")

  await prisma.inboxLabelConversation.deleteMany({
    where: { conversation_id: conversation.id, label_id: idParam(labelId, "Label") },
  })
  return ok({ ok: true })
})
