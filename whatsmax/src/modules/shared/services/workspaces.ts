import { prisma } from "@/lib/db"

export interface AccessibleWorkspace {
  id: number
  name: string
  role: string
  is_owner: boolean
  created_at: Date
}

/**
 * User::accessibleWorkspaces() — workspaces the user owns merged with those
 * joined through workspace_user, ordered by id. An owned workspace without a
 * pivot row is still listed (its role reads "owner").
 */
export async function listAccessibleWorkspaces(userId: number): Promise<AccessibleWorkspace[]> {
  const rows = await prisma.workspace.findMany({
    where: { OR: [{ owner_id: userId }, { members: { some: { user_id: userId } } }] },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      owner_id: true,
      created_at: true,
      members: { where: { user_id: userId }, select: { role: true }, take: 1 },
    },
  })
  return rows.map((w) => ({
    id: w.id,
    name: w.name,
    role: w.owner_id === userId ? "owner" : (w.members[0]?.role ?? "member"),
    is_owner: w.owner_id === userId,
    created_at: w.created_at,
  }))
}

/**
 * ClientWorkspaceService::syncUser (lines 59-66): attach a client's user to
 * every workspace of that client they cannot already access, as `member`.
 */
export async function attachUserToClientWorkspaces(
  userId: number,
  clientId: number | null,
  role = "member"
): Promise<void> {
  if (!clientId) return
  const workspaces = await prisma.workspace.findMany({
    where: { client_id: clientId },
    orderBy: { id: "asc" },
    select: { id: true, owner_id: true },
  })
  for (const w of workspaces) {
    if (w.owner_id === userId) continue
    await prisma.workspaceUser.upsert({
      where: { workspace_id_user_id: { workspace_id: w.id, user_id: userId } },
      create: { workspace_id: w.id, user_id: userId, role },
      update: {},
    })
  }
  // users.workspace_id defaults to the first accessible workspace.
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { workspace_id: true } })
  if (user && !user.workspace_id && workspaces[0]) {
    await prisma.user.update({ where: { id: userId }, data: { workspace_id: workspaces[0].id } })
  }
}
