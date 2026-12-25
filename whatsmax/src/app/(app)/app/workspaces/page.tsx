import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { listAccessibleWorkspaces } from "@/modules/shared/services/workspaces"
import { WorkspacesClient, type WorkspaceRow } from "@/components/account/workspaces-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("workspaces.title") }
}

export default async function WorkspacesPage() {
  const user = await requireUserPage()
  const activeId = await getWorkspaceId()

  // User::accessibleWorkspaces — owned + member, including owned-without-pivot.
  const rows = await listAccessibleWorkspaces(user.id)
  const workspaces: WorkspaceRow[] = rows.map((w) => ({
    id: w.id,
    name: w.name,
    role: w.role,
    is_owner: w.is_owner,
    is_active: w.id === activeId,
    created_at: w.created_at.toISOString(),
  }))

  return <WorkspacesClient workspaces={workspaces} activeId={activeId} />
}
