import type { ColumnDatum } from "@/components/charts/column-chart"
import type { SparkPoint } from "@/components/charts/sparkline"
import { dayLabels } from "@/modules/analytics/client-range"

/**
 * Adapters from the analytics service's `{ date, ...values }` day rows to the
 * chart components' props. Pure — safe in server and client components.
 */

type DayRow = { date: string } & Record<string, number | string>

/** Day rows → stacked columns; `keys` order must match the chart's `series`. */
export function columnsFromSeries(rows: DayRow[], keys: string[]): ColumnDatum[] {
  return rows.map((row) => {
    const { label, title } = dayLabels(row.date)
    return { label, title, values: keys.map((key) => Number(row[key] ?? 0)) }
  })
}

/** Day rows → sparkline points, summing `keys` per day. */
export function sparkFromSeries(rows: DayRow[], keys: string[]): SparkPoint[] {
  return rows.map((row) => ({
    label: dayLabels(row.date).title,
    value: keys.reduce((sum, key) => sum + Number(row[key] ?? 0), 0),
  }))
}

/**
 * `whatsapp` → `Whatsapp`, `guardrail_trip` → `Guardrail trip`. Pass the
 * translated `unknown` label for an empty value (`t("dashboard.unknown")`).
 */
export function humanize(value: string, unknown = "Unknown"): string {
  const text = value.replace(/_/g, " ").trim()
  return text ? text[0].toUpperCase() + text.slice(1) : unknown
}
