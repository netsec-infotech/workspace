import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../../_lib/resources"

/** GET /api/v1/ai/chatbots — the workspace's chatbots. */
export const GET = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "ai:read")
  const rows = await prisma.aiChatbot.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
  })
  return ok({
    data: rows.map((b) => ({
      id: b.id,
      name: b.name,
      enabled: b.enabled,
      kb_id: b.ai_kb_id,
      channels: (b.channels as unknown[]) ?? [],
      created_at: iso(b.created_at),
    })),
  })
})
