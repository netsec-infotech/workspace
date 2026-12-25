import { prisma } from "@/lib/db"

/**
 * Workspace access check shared by the tenancy resolver and the Auth.js JWT
 * callback (kept free of `@/lib/auth` imports so both can use it). Mirrors
 * User::accessibleWorkspaces(): a user may act in a workspace they own or hold
 * a workspace_user membership in — WorkspacePolicy::view in the Laravel app.
 */
export async function canAccessWorkspace(
  userId: number,
  workspaceId: number
): Promise<boolean> {
  if (!Number.isInteger(userId) || userId <= 0) return false
  if (!Number.isInteger(workspaceId) || workspaceId <= 0) return false
  const workspace = await prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      OR: [{ owner_id: userId }, { members: { some: { user_id: userId } } }],
    },
    select: { id: true },
  })
  return workspace !== null
}
