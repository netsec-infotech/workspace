import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { deleteDocument } from "@/modules/ai/services/rag"

type Ctx = { params: Promise<{ id: string; docId: string }> }

/** DELETE /api/v1/ai/knowledge-bases/{id}/documents/{docId} — remove a document + chunks. */
export const DELETE = handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "ai:write")
  guardDemo()
  const { id, docId } = await ctx.params

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { id: numericParam(id, "Knowledge base"), workspace_id: workspaceId },
  })
  if (!kb) throw notFound("Knowledge base not found.")

  const doc = await prisma.aiKbDocument.findFirst({
    where: { id: numericParam(docId, "Document"), kb_id: kb.id },
  })
  if (!doc) throw notFound("Document not found.")

  await deleteDocument(doc)
  return ok({ ok: true })
})
