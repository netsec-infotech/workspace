import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../../../_lib/resources"

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/v1/ai/knowledge-bases/{id} — a KB with its documents. */
export const GET = handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "ai:read")
  const { id } = await ctx.params

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { id: numericParam(id, "Knowledge base"), workspace_id: workspaceId },
    include: { documents: { orderBy: { id: "desc" } } },
  })
  if (!kb) throw notFound("Knowledge base not found.")

  return ok({
    id: kb.id,
    name: kb.name,
    embedding_model: kb.embedding_model,
    status: kb.status,
    workspace_id: kb.workspace_id,
    documents_count: kb.documents.length,
    created_at: iso(kb.created_at),
    documents: kb.documents.map((d) => ({
      id: d.id,
      kb_id: d.kb_id,
      source_type: d.source_type,
      source_ref: d.source_ref,
      title: d.title,
      status: d.status,
      error_message: d.error_message,
      created_at: iso(d.created_at),
    })),
  })
})
