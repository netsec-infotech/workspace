import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { NOTIFIABLE_TYPE } from "@/lib/notifications"
import { NOTIFICATION_TYPE } from "@/modules/shared/services/workspace-export"
import { DataExportClient } from "@/components/settings/data-export-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("data_export.title") }
}

/** Signed links last 72h; decided here so the client component's render stays pure. */
function hasExpired(iso: string | null | undefined): boolean {
  return iso ? new Date(iso).getTime() < Date.now() : false
}

/** Settings → Data export (mirrors Client/Settings/DataExportController@index). */
export default async function DataExportPage() {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const latest = await prisma.notification.findFirst({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id, type: NOTIFICATION_TYPE },
    orderBy: { created_at: "desc" },
    select: { data: true, created_at: true },
  })
  const data = (latest?.data ?? null) as { download_url?: string; expires_at?: string } | null

  return (
    <DataExportClient
      hasWorkspace={workspaceId !== null}
      latestExport={
        latest
          ? {
              generated_at: latest.created_at.toISOString(),
              download_url: data?.download_url ?? null,
              expires_at: data?.expires_at ?? null,
              expired: hasExpired(data?.expires_at),
            }
          : null
      }
    />
  )
}
