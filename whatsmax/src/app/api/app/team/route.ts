import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { requireManager } from "./_shared"

/**
 * Team members of the active workspace (workspace_user → user) plus pending
 * invitations. Mirrors Client/TeamController, scoped to the active workspace:
 * administrators only, and invitation tokens are never exposed.
 */

export const GET = handler(async () => {
  const user = await requireUser()
  const workspaceId = await requireWorkspaceId()
  await requireManager(user.id, workspaceId)

  const [workspace, memberships] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, owner_id: true },
    }),
    prisma.workspaceUser.findMany({
      where: { workspace_id: workspaceId },
      orderBy: [{ role: "asc" }, { id: "asc" }],
      select: {
        id: true,
        role: true,
        created_at: true,
        user: { select: { id: true, name: true, email: true, status: true, client_role: true } },
      },
    }),
  ])

  const members = memberships.map((m) => ({
    id: m.id,
    user_id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    client_role: m.user.client_role ?? "staff",
    status: m.user.status ?? "active",
    is_owner: workspace?.owner_id === m.user.id,
    is_self: m.user.id === user.id,
    created_at: m.created_at.toISOString(),
  }))

  // Pending invitations belong to the client, not the inviter
  // (TeamController@index lists every pending invitation of the client).
  const invitations = await prisma.invitation.findMany({
    where: {
      ...(user.client_id ? { client_id: user.client_id } : { invited_by: user.id }),
      accepted_at: null,
      expires_at: { gt: new Date() },
    },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      expires_at: true,
      created_at: true,
    },
  })

  return ok({
    members,
    invitations: invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      expires_at: inv.expires_at.toISOString(),
      created_at: inv.created_at.toISOString(),
    })),
    canManage: true,
  })
})
