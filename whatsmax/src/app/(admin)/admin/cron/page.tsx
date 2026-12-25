import { requirePermissionPage } from "@/lib/rbac"
import { readHeartbeat } from "@/app/api/admin/cron/heartbeat/route"
import { CronSetupClient } from "@/components/admin/system/cron-setup"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("cron.title") }
}

/** The recurring tasks the scheduler dispatches — mirrors routes/console.php. */
const SCHEDULED_TASKS = [
  { descriptionKey: "cron.task_campaign_batches", intervalKey: "cron.freq.every_minute" },
  { descriptionKey: "cron.task_automation_runs", intervalKey: "cron.freq.every_minute" },
  { descriptionKey: "cron.task_social_posts", intervalKey: "cron.freq.every_minute" },
  { descriptionKey: "cron.task_subscriptions", intervalKey: "cron.freq.hourly" },
  { descriptionKey: "cron.task_webhook_retries", intervalKey: "cron.freq.every_5_minutes" },
  { descriptionKey: "cron.task_prune", intervalKey: "cron.freq.daily" },
]

export default async function AdminCronPage() {
  await requirePermissionPage("view_settings")
  const heartbeat = await readHeartbeat()
  const { t } = await getT()
  const tasks = SCHEDULED_TASKS.map((task) => ({ description: t(task.descriptionKey), interval: t(task.intervalKey) }))
  return (
    <CronSetupClient basePath={process.cwd()} initial={heartbeat} tasks={tasks} />
  )
}
