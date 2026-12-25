import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { QUEUES, dispatch } from "@/lib/queue"
import { findKbDocument } from "@/modules/ai/services/kb-documents"

type Ctx = { params: Promise<{ uuid: string; docId: string }> }

/**
 * Re-index a knowledge-base document (AiKnowledgeBaseController@reindex): reset
 * it to pending and re-enqueue the `index-document` job, which re-fetches
 * (url/file/sitemap) or re-reads the stored body and rebuilds its chunks +
 * embeddings. `[docId]` is the document uuid (Laravel route key) or numeric id.
 */
export const POST = handler(async (_req, ctx: Ctx) => {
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

  // Re-queuing clears the previous failure reason (port-only column).
  await prisma.aiKbDocument.update({
    where: { id: doc.id },
    data: { status: "pending", error_message: null },
  })
  await dispatch(QUEUES.ai, "index-document", { documentId: doc.id })

  return ok({ id: doc.id, uuid: doc.uuid, status: "pending", error_message: null })
})
