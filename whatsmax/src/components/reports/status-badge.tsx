"use client"

import { useTranslation } from "react-i18next"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** Shared status → color map mirroring the broadcasting list styling. */
const STATUS_COLORS: Record<string, string> = {
  // generic / campaign
  draft: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  queued: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  pending: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  sending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  sent: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  delivered: "bg-green-500/15 text-green-700 dark:text-green-400",
  read: "bg-green-500/15 text-green-700 dark:text-green-400",
  completed: "bg-green-500/15 text-green-700 dark:text-green-400",
  published: "bg-green-500/15 text-green-700 dark:text-green-400",
  paused: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  failed: "bg-red-500/15 text-red-700 dark:text-red-400",
  cancelled: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  // conversations
  open: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  resolved: "bg-green-500/15 text-green-700 dark:text-green-400",
  snoozed: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  // automation runs
  running: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  waiting: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  // social
  scheduled: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  publishing: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  // ai
  ok: "bg-green-500/15 text-green-700 dark:text-green-400",
  error: "bg-red-500/15 text-red-700 dark:text-red-400",
  guardrail_trip: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  return (
    <Badge variant="secondary" className={cn(STATUS_COLORS[status])}>
      {t(`reports.status_${status}`, { defaultValue: status.replace(/_/g, " ") })}
    </Badge>
  )
}
