import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../../_lib/resources"
import { kbCreateSchema } from "../../_lib/schemas"

/** GET /api/v1/ai/knowledge-bases — KBs with document counts. */
export const GET = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "ai:read")
  const rows = await prisma.aiKnowledgeBase.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
    include: { _count: { select: { documents: true } } },
  })
  return ok({
    data: rows.map((kb) => ({
      id: kb.id,
      name: kb.name,
      embedding_model: kb.embedding_model,
      status: kb.status,
      workspace_id: kb.workspace_id,
      documents_count: kb._count.documents,
      created_at: iso(kb.created_at),
    })),
  })
})

/** POST /api/v1/ai/knowledge-bases — create a knowledge base. */
export const POST = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "ai:write")
  guardDemo()
  const data = await parseBody(req, kbCreateSchema)

  const kb = await prisma.aiKnowledgeBase.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: data.name,
      ...(data.embedding_model ? { embedding_model: data.embedding_model } : {}),
    },
  })

  return created({
    id: kb.id,
    name: kb.name,
    embedding_model: kb.embedding_model,
    status: kb.status,
    workspace_id: kb.workspace_id,
    documents_count: 0,
    created_at: iso(kb.created_at),
  })
})
