import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { isManager } from "@/app/api/app/team/_shared"
import { EmptyState } from "@/components/empty-state"
import { Users } from "lucide-react"
import {
  TeamClient,
  type MemberRow,
  type InvitationRow,
} from "@/components/account/team-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("team.page_title") }
}

export default async function TeamPage() {
  const { t } = await getT()
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return (
      <EmptyState
        icon={Users}
        title={t("client.no_workspace_title")}
        description={t("team.no_workspace_desc")}
      />
    )
  }

  // Client/TeamController aborts 403 for staff.
  if (!(await isManager(user.id, workspaceId))) {
    return (
      <EmptyState
        icon={Users}
        title={t("team.admins_only")}
        description={t("team.admins_only_desc")}
      />
    )
  }

  const [workspace, memberships, invitations] = await Promise.all([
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
    // TeamController@index: every pending invitation of the client.
    prisma.invitation.findMany({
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
    }),
  ])

  const members: MemberRow[] = memberships.map((m) => ({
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

  const invitationRows: InvitationRow[] = invitations.map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    expires_at: inv.expires_at.toISOString(),
    created_at: inv.created_at.toISOString(),
  }))

  return (
    <TeamClient
      members={members}
      invitations={invitationRows}
      canManage
    />
  )
}
