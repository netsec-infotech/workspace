import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
import { kbCreateSchema } from "@/modules/ai/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const kbs = await prisma.aiKnowledgeBase.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
    include: { _count: { select: { documents: true } } },
  })
  const data = kbs.map((kb) => ({
    id: kb.id,
    uuid: kb.uuid,
    name: kb.name,
    embedding_model: kb.embedding_model,
    dimensions: kb.dimensions,
    status: kb.status,
    documents_count: kb._count.documents,
    created_at: kb.created_at.toISOString(),
  }))
  return ok({ data })
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  // `limit:knowledge_bases,knowledge_bases` (AI/routes/web.php:15). As in
  // Laravel the `knowledge_bases` meter is never incremented, so this only
  // blocks plans whose limit is 0 — kept identical on purpose.
  await enforceLimit(workspaceId, "knowledge_bases", "knowledge_bases")
  const body = await parseBody(req, kbCreateSchema)
  const kb = await prisma.aiKnowledgeBase.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: body.name,
      ...(body.embedding_model ? { embedding_model: body.embedding_model } : {}),
      ...(body.dimensions ? { dimensions: body.dimensions } : {}),
    },
  })
  return created(kb)
})
