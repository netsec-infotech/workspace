import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import {
  KnowledgeBasesClient,
  type KbRow,
} from "@/components/ai/knowledge-bases-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ai.kb_title") }
}

export default async function AiKnowledgeBasesPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return <KnowledgeBasesClient knowledgeBases={[]} />
  }

  const kbs = await prisma.aiKnowledgeBase.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
    include: { _count: { select: { documents: true } } },
  })

  const rows: KbRow[] = kbs.map((kb) => ({
    id: kb.id,
    uuid: kb.uuid,
    name: kb.name,
    status: kb.status,
    embedding_model: kb.embedding_model,
    documents_count: kb._count.documents,
    created_at: kb.created_at.toISOString(),
  }))

  return <KnowledgeBasesClient knowledgeBases={rows} />
}
