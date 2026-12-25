"use client"

import { useTranslation } from "react-i18next"
import { Flame, Thermometer, Snowflake, Clock, AlarmClock } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ScoreBand } from "./pipeline-types"

const BAND_STYLES: Record<ScoreBand, { labelKey: string; icon: typeof Flame; className: string }> = {
  hot: {
    labelKey: "leads.band_hot",
    icon: Flame,
    className:
      "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
  },
  warm: {
    labelKey: "leads.band_warm",
    icon: Thermometer,
    className:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700",
  },
  cold: {
    labelKey: "leads.band_cold",
    icon: Snowflake,
    className: "bg-muted text-muted-foreground border-border",
  },
}

/**
 * A lead's qualification band and score. An unscored lead renders nothing rather
 * than a misleading zero.
 */
export function ScoreBadge({
  band,
  score,
  showScore = true,
}: {
  band: ScoreBand | null
  score?: number | null
  showScore?: boolean
}) {
  const { t } = useTranslation()
  if (!band) return null
  const { labelKey, icon: Icon, className } = BAND_STYLES[band] ?? BAND_STYLES.cold
  const label = t(labelKey)

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium",
        className
      )}
      title={label}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      {showScore && score !== null && score !== undefined && <span>{score}</span>}
    </span>
  )
}

/** Whole days between now and `date` — negative once it's in the past. */
export function daysUntil(date: string | Date): number {
  const then = new Date(date)
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round(
    (startOfDay(then).getTime() - startOfDay(new Date()).getTime()) / 86_400_000
  )
}

type FollowUpTone = "overdue" | "today" | "upcoming"

export function followUpState(
  date: string | null | undefined
): { tone: FollowUpTone; days: number } | null {
  if (!date) return null
  const days = daysUntil(date)
  if (days < 0) return { tone: "overdue", days: Math.abs(days) }
  if (days === 0) return { tone: "today", days: 0 }
  return { tone: "upcoming", days }
}

const FOLLOW_UP_TONES: Record<FollowUpTone, string> = {
  overdue:
    "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
  today:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700",
  upcoming: "bg-muted text-muted-foreground border-border",
}

/** The lead's next follow-up, or nothing at all when none is scheduled. */
export function FollowUpBadge({
  date,
  className,
}: {
  date: string | null | undefined
  className?: string
}) {
  const { t } = useTranslation()
  const state = followUpState(date)
  if (!state || !date) return null

  const label =
    state.tone === "overdue"
      ? t("leads.follow_up_overdue", { count: state.days })
      : state.tone === "today"
        ? t("leads.follow_up_today")
        : t("leads.follow_up_in", { count: state.days })

  const Icon = state.tone === "overdue" ? AlarmClock : Clock

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium",
        FOLLOW_UP_TONES[state.tone],
        className
      )}
      title={new Date(date).toLocaleString()}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  )
}
