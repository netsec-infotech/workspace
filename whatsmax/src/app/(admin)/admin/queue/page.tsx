import { requirePermissionPage } from "@/lib/rbac"
import { collectQueueStats } from "@/app/api/admin/queue/route"
import { listFailedJobs } from "@/lib/queue"
import { QueueMonitorClient } from "@/components/admin/system/queue-monitor"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("queue.title") }
}

export default async function AdminQueuePage() {
  await requirePermissionPage("view_settings")
  const [stats, failedJobs] = await Promise.all([collectQueueStats(), listFailedJobs(100)])
  return <QueueMonitorClient initial={{ ...stats, failed_jobs: failedJobs }} />
}
