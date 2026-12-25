import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { ChatbotsClient, type ChatbotRow } from "@/components/ai/chatbots-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ai.chatbots_title") }
}

export default async function AiChatbotsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return <ChatbotsClient chatbots={[]} knowledgeBases={[]} />
  }

  const [chatbots, kbs] = await Promise.all([
    prisma.aiChatbot.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { id: "desc" },
    }),
    prisma.aiKnowledgeBase.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ])

  const rows: ChatbotRow[] = chatbots.map((c) => ({
    id: c.id,
    uuid: c.uuid,
    name: c.name,
    ai_kb_id: c.ai_kb_id,
    system_prompt: c.system_prompt,
    tone: c.tone,
    max_context_chunks: c.max_context_chunks,
    fallback_reply: c.fallback_reply,
    enabled: c.enabled,
  }))

  return <ChatbotsClient chatbots={rows} knowledgeBases={kbs} />
}
