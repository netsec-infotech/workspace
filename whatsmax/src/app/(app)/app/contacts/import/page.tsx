import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { ImportClient } from "@/components/contacts/import-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("contacts_import.title") }
}

export default async function ImportContactsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  // Tags + static segments feed the "apply to every row" pickers
  // (ContactController::index passes the same lists to ImportCsvModal).
  const [tags, segments] = workspaceId
    ? await Promise.all([
        prisma.contactTag.findMany({
          where: { workspace_id: workspaceId },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
        prisma.segment.findMany({
          where: { workspace_id: workspaceId, type: "static" },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
      ])
    : [[], []]

  return <ImportClient tags={tags} segments={segments} />
}
