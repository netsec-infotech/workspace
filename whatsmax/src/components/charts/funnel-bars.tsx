"use client"

import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

export type FunnelStage = {
  label: string
  value: number
}

/**
 * Ordinal ramp — four steps of one hue, faintest first. Stage order carries
 * meaning here (sent → delivered → read → clicked), so the colour deepens with
 * the stage instead of every bar sharing one slot.
 */
const RAMP = ["bg-viz-ramp-1", "bg-viz-ramp-2", "bg-viz-ramp-3", "bg-viz-ramp-4"]

/**
 * Horizontal funnel. Each bar is a share of the *first* stage, so the reader
 * sees drop-off directly rather than having to divide. Values are direct-labelled,
 * so nothing is gated behind a hover.
 */
export function FunnelBars({
  stages,
  emptyLabel,
  className,
}: {
  stages: FunnelStage[]
  emptyLabel?: string
  className?: string
}) {
  const { t } = useTranslation()
  const base = stages[0]?.value ?? 0

  if (stages.length === 0 || base === 0) {
    return (
      <p className="text-muted-foreground text-sm">{emptyLabel ?? t("dashboard.no_sends_period")}</p>
    )
  }

  return (
    <ol className={cn("space-y-3.5", className)}>
      {stages.map((stage, i) => {
        const pct = Math.round((stage.value / base) * 1000) / 10
        return (
          <li key={stage.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{stage.label}</span>
              <span className="shrink-0 tabular-nums">
                {stage.value.toLocaleString()}
                {i > 0 && (
                  <span className="text-muted-foreground ml-1.5 text-xs">{pct}%</span>
                )}
              </span>
            </div>
            <div className="bg-muted h-2.5 w-full overflow-hidden rounded-full">
              <div
                className={cn("h-full rounded-full", RAMP[Math.min(i, RAMP.length - 1)])}
                style={{ width: `${Math.max(pct, stage.value > 0 ? 1.5 : 0)}%` }}
              />
            </div>
          </li>
        )
      })}
    </ol>
  )
}
