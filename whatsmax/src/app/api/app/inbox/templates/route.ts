import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"

/**
 * Approved WhatsApp templates for the inbox template picker (used when the
 * 24h session is closed) — port of InboxController@templates.
 */
export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()

  const templates = await prisma.whatsappTemplate.findMany({
    where: { workspace_id: workspaceId, status: "APPROVED" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      language: true,
      category: true,
      components: true,
    },
  })

  return ok(templates)
})
