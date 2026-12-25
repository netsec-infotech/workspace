import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import {
  KnowledgeBaseDetailClient,
  type DocumentRow,
} from "@/components/ai/knowledge-base-detail-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ai.knowledge_base") }
}

export default async function AiKnowledgeBaseDetailPage({
  params,
}: {
  params: Promise<{ uuid: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params

  if (!workspaceId) notFound()

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!kb) notFound()

  const documents = await prisma.aiKbDocument.findMany({
    where: { kb_id: kb.id },
    orderBy: { id: "desc" },
  })

  const rows: DocumentRow[] = documents.map((d) => ({
    id: d.id,
    uuid: d.uuid,
    source_type: d.source_type,
    source_ref: d.source_ref,
    title: d.title,
    status: d.status,
    tokens: d.tokens,
    created_at: d.created_at.toISOString(),
  }))

  return (
    <KnowledgeBaseDetailClient
      kb={{ uuid: kb.uuid, name: kb.name, status: kb.status }}
      documents={rows}
    />
  )
}
