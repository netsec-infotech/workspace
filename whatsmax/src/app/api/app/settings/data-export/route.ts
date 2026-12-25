import { handler, ok } from "@/lib/api"
import { prisma } from "@/lib/db"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { QUEUES, dispatch } from "@/lib/queue"
import { NOTIFICATION_TYPE } from "@/modules/shared/services/workspace-export"

/**
 * GDPR data export — mirrors Client/Settings/DataExportController.
 * GET returns the latest export state (from the export-ready notification);
 * POST enqueues GenerateWorkspaceExportJob's equivalent on the mail queue.
 */

const NOTIFIABLE_TYPE = "App\\Models\\User"

export const GET = handler(async () => {
  const user = await requireUser()
  await requireWorkspaceId()

  const latest = await prisma.notification.findFirst({
    where: {
      notifiable_type: NOTIFIABLE_TYPE,
      notifiable_id: user.id,
      type: NOTIFICATION_TYPE,
    },
    orderBy: { created_at: "desc" },
    select: { data: true, created_at: true },
  })

  const data = (latest?.data ?? null) as { download_url?: string } | null
  return ok({
    latest_export: latest
      ? {
          generated_at: latest.created_at.toISOString(),
          download_url: data?.download_url ?? null,
        }
      : null,
  })
})

export const POST = handler(async () => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  await dispatch(QUEUES.mail, "workspace-export", {
    workspaceId,
    userId: user.id,
  })

  return ok({
    message:
      "Your export is being generated. You will receive an email with the download link shortly.",
  })
})
