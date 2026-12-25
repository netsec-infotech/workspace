import { prisma } from "@/lib/db"
import { forbidden, notFound } from "@/lib/api"

/**
 * Caller must be the workspace owner or an administrator member. Ports the
 * `isClientAdministrator()` gate on Client/TeamController and
 * Client/InvitationController — staff are barred from team management.
 */
export async function requireManager(userId: number, workspaceId: number) {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { owner_id: true },
  })
  if (!workspace) throw notFound("Workspace not found.")
  if (workspace.owner_id === userId) return workspace

  const membership = await prisma.workspaceUser.findFirst({
    where: { workspace_id: workspaceId, user_id: userId, role: "administrator" },
    select: { id: true },
  })
  if (!membership) {
    throw forbidden("Only the workspace owner or an administrator can manage members.")
  }
  return workspace
}

/** Non-throwing variant for pages and list payloads. */
export async function isManager(userId: number, workspaceId: number): Promise<boolean> {
  try {
    await requireManager(userId, workspaceId)
    return true
  } catch {
    return false
  }
}
