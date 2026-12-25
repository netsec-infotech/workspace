import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Sparkline, type SparkPoint } from "@/components/charts/sparkline"

/**
 * Accent key, shared with `config/feature-overviews.ts`. The tile itself no
 * longer paints it — a row of four differently tinted tiles says "four
 * categories" when the measures are peers — but the prop stays so call sites
 * and the overview config keep their shape.
 */
export type StatAccent = "brand" | "alt" | "mint" | "ink" | "danger"

export type StatDelta = {
  /** Percentage change against the comparison period, or null when there is no baseline. */
  percent: number | null
  /** Names the period compared against, e.g. "vs previous 30 days". */
  label: string
  /** Shown instead of a percentage when there is no baseline (translated by the caller). */
  emptyLabel?: string
  /** Set when a fall is the good outcome — response times, failure counts. */
  lowerIsBetter?: boolean
}

export function StatCard({
  title,
  value,
  hint,
  delta,
  trend,
  className,
}: {
  title: string
  value: string | number
  /** Accepted for call-site compatibility; the tile is label-and-number only. */
  icon?: LucideIcon
  hint?: string
  accent?: StatAccent
  /** Change against a comparison period, rendered under the value. */
  delta?: StatDelta
  /** Optional trend line for the same measure, drawn beside the value. */
  trend?: SparkPoint[]
  className?: string
}) {
  // A run of zeros draws a flat rule along the floor, which reads as a
  // divider rather than as data. No line is the honest rendering of no data.
  const showTrend = trend !== undefined && trend.length > 1 && trend.some((p) => p.value > 0)

  return (
    <div
      className={cn(
        "bg-card text-card-foreground shadow-soft rounded-xl border px-4 py-3.5",
        className
      )}
    >
      <p className="text-muted-foreground truncate text-sm">{title}</p>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <p className="text-2xl leading-8 font-semibold tracking-tight">{value}</p>
        {showTrend && <Sparkline data={trend} className="mb-1 h-7 w-20 shrink-0" />}
      </div>
      {delta && <DeltaLine {...delta} />}
      {hint && <p className="text-muted-foreground mt-1 text-xs">{hint}</p>}
    </div>
  )
}

/**
 * Direction line. Colour encodes *good or bad*, not up or down — a rise in
 * first-response time is a regression and gets the destructive token.
 */
function DeltaLine({ percent, label, emptyLabel, lowerIsBetter }: StatDelta) {
  if (percent === null || !Number.isFinite(percent)) {
    return (
      <p className="text-muted-foreground mt-1 text-xs">{emptyLabel ?? "Nothing to compare yet"}</p>
    )
  }

  const flat = Math.abs(percent) < 0.5
  const good = lowerIsBetter ? percent < 0 : percent > 0
  const DirectionIcon = flat ? Minus : percent > 0 ? ArrowUpRight : ArrowDownRight

  return (
    <p className="mt-1 flex items-center gap-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium tabular-nums",
          flat ? "text-muted-foreground" : good ? "text-brand" : "text-destructive"
        )}
      >
        <DirectionIcon className="size-3.5" aria-hidden />
        {flat ? "0%" : `${percent > 0 ? "+" : "−"}${Math.abs(Math.round(percent))}%`}
      </span>
      <span className="text-muted-foreground truncate">{label}</span>
    </p>
  )
}
