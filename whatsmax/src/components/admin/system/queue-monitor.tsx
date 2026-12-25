"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  RefreshCw,
  Loader2,
  AlertTriangle,
  Clock,
  Server,
  RotateCcw,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { StatCard } from "@/components/dashboard/stat-card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import type { QueueStats } from "@/app/api/admin/queue/route"
import type { FailedJobRow } from "@/lib/queue"

type QueueView = QueueStats & { failed_jobs: FailedJobRow[] }

export function QueueMonitorClient({ initial }: { initial: QueueView }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [stats, setStats] = useState<QueueView>(initial)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const res = await fetch("/api/admin/queue", { cache: "no-store" })
      if (res.ok) setStats(await res.json())
      router.refresh()
    } finally {
      setRefreshing(false)
    }
  }, [router])

  /** Every failed-job action is the same POST/DELETE → toast → refresh cycle. */
  const act = useCallback(
    async (key: string, url: string, method: "POST" | "DELETE", fallback: string) => {
      if (busy) return
      setBusy(key)
      try {
        const res = await fetch(url, { method })
        const body = res.status === 204 ? {} : await res.json().catch(() => ({}))
        if (res.ok) {
          toast.success(body?.message || fallback)
          const fresh = await fetch("/api/admin/queue", { cache: "no-store" })
          if (fresh.ok) setStats(await fresh.json())
          router.refresh()
        } else {
          toast.error(body?.message || t("queue.action_failed"))
        }
      } finally {
        setBusy(null)
      }
    },
    [busy, router, t]
  )

  const failedJobs = stats.failed_jobs ?? []

  const automationRows: [string, number][] = [
    [t("queue.col_pending"), stats.automation.pending],
    [t("queue.status_running"), stats.automation.running],
    [t("queue.status_waiting"), stats.automation.waiting],
    [t("queue.status_completed"), stats.automation.completed],
    [t("queue.col_failed"), stats.automation.failed],
  ]
  const campaignRows: [string, number][] = [
    [t("queue.status_draft"), stats.campaigns.draft],
    [t("queue.status_queued"), stats.campaigns.queued],
    [t("queue.status_sending"), stats.campaigns.sending],
    [t("queue.status_paused"), stats.campaigns.paused],
    [t("queue.status_completed"), stats.campaigns.completed],
    [t("queue.col_failed"), stats.campaigns.failed],
  ]
  const aiRows: [string, number][] = [
    [t("queue.status_ok"), stats.ai.ok],
    [t("queue.status_error"), stats.ai.error],
    [t("queue.status_guardrail"), stats.ai.guardrail_trip],
  ]

  return (
    <div className="space-y-6">
      <PageHeader title={t("queue.title")} description={t("queue.subtitle")}>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          {t("common.refresh")}
        </Button>
      </PageHeader>

      <PageOverview feature="admin-queue" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title={t("queue.pending_work")} value={stats.pending_total} icon={Clock} hint={t("queue.pending_hint")} />
        <StatCard title={t("queue.failed_work")} value={stats.failed_total} icon={AlertTriangle} hint={t("queue.failed_hint")} />
        <StatCard title={t("queue.queues")} value={stats.queues.length} icon={Server} hint={t("queue.queues_hint")} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("queue.how_title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-muted-foreground text-sm">
            {t("queue.how_desc")}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {stats.queues.map((q) => (
              <Badge key={q} variant="secondary" className="font-mono">
                {q}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">
            {t("queue.failed_jobs")} {failedJobs.length > 0 && `(${failedJobs.length})`}
          </CardTitle>
          {failedJobs.length > 0 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  act("retry-all", "/api/admin/queue/retry-all", "POST", t("queue.retry_all_done"))
                }
              >
                {busy === "retry-all" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                {t("queue.retry_all")}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  act("flush", "/api/admin/queue/flush", "POST", t("queue.flushed"))
                }
              >
                {busy === "flush" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                {t("admin.queue.flush")}
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {failedJobs.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {t("queue.no_failed_jobs_redis")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("queue.col_queue")}</TableHead>
                    <TableHead>{t("queue.col_job")}</TableHead>
                    <TableHead>{t("queue.col_attempts")}</TableHead>
                    <TableHead>{t("queue.col_failed_at")}</TableHead>
                    <TableHead>{t("queue.col_exception")}</TableHead>
                    <TableHead className="text-right">{t("common.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {failedJobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono">
                          {job.queue}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{job.name}</TableCell>
                      <TableCell className="tabular-nums">{job.attempts}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {job.failedAt ? new Date(job.failedAt).toLocaleString() : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-md truncate text-xs">
                        {job.failedReason || "—"}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() =>
                            act(
                              `retry:${job.id}`,
                              `/api/admin/queue/${encodeURIComponent(job.id)}/retry`,
                              "POST",
                              t("queue.retry_done")
                            )
                          }
                        >
                          {busy === `retry:${job.id}` ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RotateCcw className="h-4 w-4" />
                          )}
                          <span className="sr-only">{t("queue.retry_title")}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() =>
                            act(
                              `del:${job.id}`,
                              `/api/admin/queue/${encodeURIComponent(job.id)}`,
                              "DELETE",
                              t("queue.deleted")
                            )
                          }
                        >
                          {busy === `del:${job.id}` ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="text-destructive h-4 w-4" />
                          )}
                          <span className="sr-only">{t("queue.delete_title")}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <StatusTable title={t("queue.automation_runs")} rows={automationRows} failedKey={t("queue.col_failed")} />
        <StatusTable title={t("queue.campaigns")} rows={campaignRows} failedKey={t("queue.col_failed")} />
        <StatusTable title={t("queue.ai_runs")} rows={aiRows} failedKey={t("queue.status_error")} />
      </div>
    </div>
  )
}

function StatusTable({
  title,
  rows,
  failedKey,
}: {
  title: string
  rows: [string, number][]
  failedKey: string
}) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("queue.col_status")}</TableHead>
              <TableHead className="text-right">{t("queue.col_count")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([label, count]) => (
              <TableRow key={label}>
                <TableCell>
                  <Badge
                    variant={label === failedKey && count > 0 ? "destructive" : "secondary"}
                    className="font-normal"
                  >
                    {label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">{count}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
