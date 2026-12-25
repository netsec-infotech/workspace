import { cn } from "@/lib/utils"
import { getT } from "@/lib/t"

export type BarChartDatum = {
  label: string
  value: number
}

/**
 * Simple horizontal CSS bar chart. Each row is a `<div>` whose width is a
 * percentage of the largest value in the series — no chart library required.
 */
export async function BarChart({
  data,
  formatValue,
  barClassName,
  emptyLabel,
}: {
  data: BarChartDatum[]
  formatValue?: (value: number) => string
  barClassName?: string
  emptyLabel?: string
}) {
  const max = data.reduce((m, d) => Math.max(m, d.value), 0)

  if (data.length === 0) {
    const { t } = await getT()
    return <p className="text-muted-foreground text-sm">{emptyLabel ?? t("reports.no_data")}</p>
  }

  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = max > 0 ? Math.round((d.value / max) * 100) : 0
        return (
          <div key={d.label} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-foreground truncate">{d.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatValue ? formatValue(d.value) : d.value.toLocaleString()}
              </span>
            </div>
            <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
              <div
                className={cn("bg-primary h-full rounded-full", barClassName)}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
