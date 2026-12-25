import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { forbidden } from "@/lib/api"
import { canAccessWorkspace } from "@/lib/workspace-access"

/**
 * Workspace tenancy. The active workspace lives on the session (users.workspace_id,
 * switchable via session update). All workspace-owned queries must be scoped with
 * `whereWorkspace`, mirroring the Laravel app's per-request workspace filtering.
 */

export async function getWorkspaceId(): Promise<number | null> {
  const session = await auth()
  if (session?.user?.guard !== "web") return null
  const uid = session.user.uid

  // The JWT value is only a hint: it outlives membership changes (a removed
  // member keeps their token for up to 30 days), so access is re-checked on
  // every request — WorkspacePolicy::view in the Laravel app.
  const active = session.user.workspaceId
  if (active && (await canAccessWorkspace(uid, active))) return active

  // Fall back to the user's first membership / owned workspace.
  const membership = await prisma.workspaceUser.findFirst({
    where: { user_id: uid },
    orderBy: { id: "asc" },
    select: { workspace_id: true },
  })
  if (membership) return membership.workspace_id

  const owned = await prisma.workspace.findFirst({
    where: { owner_id: uid },
    orderBy: { id: "asc" },
    select: { id: true },
  })
  return owned?.id ?? null
}

export async function requireWorkspaceId(): Promise<number> {
  const id = await getWorkspaceId()
  if (!id) throw forbidden("No active workspace selected.")
  return id
}

/** Confirm the current user may access a given workspace. */
export async function assertWorkspaceAccess(workspaceId: number): Promise<void> {
  const session = await auth()
  if (session?.user?.guard !== "web") throw forbidden()
  if (!(await canAccessWorkspace(session.user.uid, workspaceId))) {
    throw forbidden("You do not have access to this workspace.")
  }
}

/** Spread into a Prisma `where` to scope a query to a workspace. */
export function whereWorkspace<T extends Record<string, unknown>>(
  workspaceId: number,
  extra?: T
) {
  return { workspace_id: workspaceId, ...(extra ?? {}) }
}
