"use client"

import { useState, useEffect, useCallback } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Copy, RefreshCw, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

interface Heartbeat {
  last_run: string | null
  status: "active" | "stale" | "inactive"
  seconds_ago: number | null
}

interface ScheduledTask {
  description: string
  interval: string
}

function CodeBlock({ value }: { value: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2">
      <code className="bg-muted flex-1 overflow-x-auto rounded px-3 py-2 font-mono text-sm whitespace-pre">
        {value}
      </code>
      <Button
        variant="outline"
        size="icon"
        onClick={() => {
          navigator.clipboard.writeText(value)
          toast.success(t("cron.copied"))
        }}
      >
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  )
}

const STATUS_META: Record<Heartbeat["status"], { labelKey: string; className: string }> = {
  active: { labelKey: "common.active", className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  stale: { labelKey: "cron.status_stale", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
  inactive: { labelKey: "common.inactive", className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
}

export function CronSetupClient({
  basePath,
  initial,
  tasks,
}: {
  basePath: string
  initial: Heartbeat
  tasks: ScheduledTask[]
}) {
  const { t } = useTranslation()
  const [hb, setHb] = useState<Heartbeat>(initial)
  const [refreshing, setRefreshing] = useState(false)

  const cronLine = `* * * * * cd ${basePath} && node scripts/scheduler >> /dev/null 2>&1`

  // Queue worker — the port's `queue:work` (CronSetup/Index.jsx:87-173). Campaigns,
  // automations, mail and webhooks are BullMQ jobs; nothing runs without it.
  const workerCommand = `cd ${basePath} && node scripts/worker`
  const pm2Block = `pm2 start scripts/worker --name whatsmax-worker --cwd ${basePath}
pm2 start scripts/scheduler --name whatsmax-scheduler --cwd ${basePath}
pm2 save && pm2 startup`
  const systemdBlock = `[Unit]
Description=WhatsMax queue worker (BullMQ)
After=network.target

[Service]
WorkingDirectory=${basePath}
ExecStart=/usr/bin/node scripts/worker
Restart=always
RestartSec=5
EnvironmentFile=${basePath}/.env
User=www-data

[Install]
WantedBy=multi-user.target`
  const supervisorBlock = `[program:whatsmax-worker]
command=/usr/bin/node scripts/worker
directory=${basePath}
autostart=true
autorestart=true
numprocs=1
user=www-data
redirect_stderr=true
stdout_logfile=${basePath}/storage/logs/worker.log`

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const res = await fetch("/api/admin/cron/heartbeat", { cache: "no-store" })
      if (res.ok) setHb(await res.json())
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(refresh, 30000)
    return () => clearInterval(timer)
  }, [refresh])

  const meta = STATUS_META[hb.status]

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("cron.title")} description={t("cron.subheading")} />

      <PageOverview feature="admin-cron" />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{t("cron.heartbeat_title")}</CardTitle>
          <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
            {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {t("common.refresh")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className={meta.className}>{t(meta.labelKey)}</Badge>
            <span className="text-muted-foreground text-sm">
              {hb.last_run
                ? `${t("cron.last_run")} ${new Date(hb.last_run).toLocaleString()}`
                : t("cron.never_run")}
            </span>
          </div>
          <p className="text-muted-foreground text-xs">
            {hb.status === "active"
              ? t("cron.status_active_desc")
              : hb.status === "stale"
                ? t("cron.status_stale_desc")
                : t("cron.status_inactive_desc")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cron.step1_title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground text-sm">
            {t("cron.step1_desc")}
          </p>
          <CodeBlock value={cronLine} />
          <p className="text-muted-foreground text-xs">
            <span className="font-medium">scripts/scheduler</span> {t("cron.scheduler_note")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cron.step2_title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            {t("cron.worker_desc")}
          </p>
          <div className="space-y-1">
            <p className="text-sm font-medium">{t("cron.run_by_hand")}</p>
            <CodeBlock value={workerCommand} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">{t("cron.pm2_title")}</p>
            <p className="text-muted-foreground text-xs">
              {t("cron.pm2_desc")}
            </p>
            <CodeBlock value={pm2Block} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">systemd</p>
            <p className="text-muted-foreground text-xs">
              {t("cron.save_as_then_run", { path: "/etc/systemd/system/whatsmax-worker.service", command: "systemctl enable --now whatsmax-worker" })}
            </p>
            <CodeBlock value={systemdBlock} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">{t("cron.supervisor_title")}</p>
            <p className="text-muted-foreground text-xs">
              {t("cron.save_as_then_run", { path: "/etc/supervisor/conf.d/whatsmax-worker.conf", command: "supervisorctl reread && supervisorctl update" })}
            </p>
            <CodeBlock value={supervisorBlock} />
          </div>
          <p className="text-muted-foreground text-xs">
            {t("cron.worker_env_note")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cron.tasks_title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {tasks.map((task, i) => (
              <li key={i} className="flex items-center justify-between gap-4 py-2">
                <span>{task.description}</span>
                <code className="text-muted-foreground bg-muted rounded px-2 py-0.5 font-mono text-xs">
                  {task.interval}
                </code>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
