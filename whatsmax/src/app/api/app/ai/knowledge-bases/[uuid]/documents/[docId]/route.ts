import { prisma } from "@/lib/db"
import { handler, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { findKbDocument } from "@/modules/ai/services/kb-documents"
import { deleteDocument } from "@/modules/ai/services/rag"

type Ctx = { params: Promise<{ uuid: string; docId: string }> }

/**
 * DELETE — port of AiKnowledgeBaseController@destroyDocument. `[docId]` is the
 * document uuid (Laravel route key) or its numeric id.
 */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid, docId } = await ctx.params

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!kb) throw notFound("Knowledge base not found.")

  const doc = await findKbDocument(kb.id, docId)
  if (!doc) throw notFound("Document not found.")

  // Chunks, vector-store points and the stored upload go with it.
  await deleteDocument(doc)
  return noContent()
})
