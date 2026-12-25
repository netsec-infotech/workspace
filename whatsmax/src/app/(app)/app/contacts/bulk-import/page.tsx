import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { BulkImportClient } from "@/components/contacts/bulk-import-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("contacts_page.bulk_import_title") }
}

/** Ports ContactController::bulkImport → Pages/Contacts/BulkImport.jsx. */
export default async function BulkImportContactsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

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

  return <BulkImportClient tags={tags} segments={segments} />
}
