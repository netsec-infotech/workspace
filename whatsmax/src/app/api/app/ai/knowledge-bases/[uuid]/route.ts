import { prisma } from "@/lib/db"
import { handler, ok, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { deleteKnowledgeBase } from "@/modules/ai/services/rag"

type Ctx = { params: Promise<{ uuid: string }> }

async function find(workspaceId: number, uuid: string) {
  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!kb) throw notFound("Knowledge base not found.")
  return kb
}

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const kb = await find(workspaceId, uuid)
  const documents = await prisma.aiKbDocument.findMany({
    where: { kb_id: kb.id },
    orderBy: { id: "desc" },
  })
  return ok({
    ...kb,
    created_at: kb.created_at.toISOString(),
    documents: documents.map((d) => ({
      ...d,
      created_at: d.created_at.toISOString(),
      updated_at: d.updated_at.toISOString(),
      last_indexed_at: d.last_indexed_at?.toISOString() ?? null,
    })),
  })
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const kb = await find(workspaceId, uuid)
  // Documents, chunks, vector-store points and stored uploads go with it.
  await deleteKnowledgeBase(kb.id)
  return noContent()
})
