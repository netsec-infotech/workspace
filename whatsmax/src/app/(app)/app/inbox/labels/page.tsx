import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { LabelsClient } from "@/components/inbox/labels-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("inbox.labels") }
}

export default async function LabelsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const labels = workspaceId
    ? await prisma.inboxLabel.findMany({
        where: { workspace_id: workspaceId },
        orderBy: { name: "asc" },
      })
    : []
  return (
    <LabelsClient labels={labels.map((l) => ({ id: l.id, name: l.name, color: l.color }))} />
  )
}
