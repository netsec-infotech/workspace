"use client"

import Link from "next/link"
import { useTranslation } from "react-i18next"
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Ban,
  PauseCircle,
} from "lucide-react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { EmptyState } from "@/components/empty-state"
import { Activity } from "lucide-react"

export interface RunLogRow {
  id: number
  node_id: string | null
  node_type: string | null
  result: string
  message: string | null
}

export interface RunRow {
  id: number
  status: string
  error: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  contact: { uuid: string; name: string } | null
  logs: RunLogRow[]
}

const STATUS_ICON: Record<string, React.ReactNode> = {
  completed: <CheckCircle2 className="h-4 w-4 text-green-700 dark:text-green-400" />,
  failed: <XCircle className="h-4 w-4 text-red-700 dark:text-red-400" />,
  running: <Loader2 className="h-4 w-4 animate-spin text-blue-700 dark:text-blue-400" />,
  pending: <Clock className="h-4 w-4 text-yellow-700 dark:text-yellow-400" />,
  waiting: <PauseCircle className="h-4 w-4 text-amber-700 dark:text-amber-400" />,
  cancelled: <Ban className="h-4 w-4 text-muted-foreground" />,
}

const LOG_COLORS: Record<string, string> = {
  ok: "text-green-700 bg-green-50 dark:bg-green-900/20 dark:text-green-300",
  error: "text-red-700 bg-red-50 dark:bg-red-900/20 dark:text-red-300",
  skipped: "text-muted-foreground bg-muted/50",
}

function fmt(iso: string | null) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function RunsClient({
  automationUuid,
  automationName,
  runs,
}: {
  automationUuid: string
  automationName: string
  runs: RunRow[]
}) {
  const { t } = useTranslation()
  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href={`/app/automations/${automationUuid}/builder`}
          className="text-muted-foreground hover:text-foreground transition"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">
          {automationName} — {t("automation.runs")}
        </h1>
      </div>

      {runs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title={t("automation.no_runs_yet")}
          description={t("automation.runs_empty_description")}
        />
      ) : (
        <Accordion type="multiple" className="space-y-3">
          {runs.map((run) => (
            <AccordionItem
              key={run.id}
              value={String(run.id)}
              className="bg-card rounded-xl border px-4"
            >
              <AccordionTrigger className="hover:no-underline">
                <div className="flex flex-1 items-center gap-3 pr-3 text-left">
                  {STATUS_ICON[run.status] ?? <Clock className="h-4 w-4" />}
                  <span className="text-sm font-medium">
                    {t("automation.run_number", { id: run.id })}
                  </span>
                  {run.contact && (
                    <span className="text-muted-foreground text-xs">{run.contact.name}</span>
                  )}
                  <span className="text-muted-foreground ml-auto text-xs">
                    {fmt(run.started_at ?? run.created_at)}
                  </span>
                  {run.error && (
                    <span className="max-w-[180px] truncate text-xs text-red-700 dark:text-red-400">
                      {run.error}
                    </span>
                  )}
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-1 pb-2">
                  <div className="text-muted-foreground mb-2 flex gap-4 text-xs">
                    <span>
                      {t("automation.col_status")}: {run.status}
                    </span>
                    <span>
                      {t("automation.completed_at")}: {fmt(run.completed_at)}
                    </span>
                  </div>
                  {run.logs.length === 0 ? (
                    <p className="text-muted-foreground text-xs">{t("automation.no_log_entries")}</p>
                  ) : (
                    run.logs.map((log) => (
                      <div
                        key={log.id}
                        className={`flex items-start gap-2 rounded px-3 py-1.5 text-xs ${LOG_COLORS[log.result] ?? ""}`}
                      >
                        <span className="w-28 shrink-0 font-mono font-semibold">
                          {log.node_type ?? log.node_id ?? "—"}
                        </span>
                        <span>{log.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
  )
}
