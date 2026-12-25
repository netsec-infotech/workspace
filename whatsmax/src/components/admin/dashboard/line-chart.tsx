"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

export type LinePoint = {
  /** Short axis label, e.g. `Sep`. */
  label: string
  /** Full label for the tooltip and table, e.g. `September 2026`. */
  title: string
  value: number
  /**
   * The value as the reader should see it, e.g. `$1,240.00`. Formatted by the
   * caller because a server page cannot hand a formatter function to a client
   * component.
   */
  display: string
}

/** Plot box in user units; the SVG stretches to its container on both axes. */
const W = 600
const H = 200

/** Round a max up to a readable axis top (1 / 2 / 2.5 / 5 × a power of ten). */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * magnitude) return step * magnitude
  }
  return 10 * magnitude
}

function compact(value: number): string {
  if (value >= 1e6) return `${(value / 1e6).toLocaleString()}M`
  if (value >= 1e3) return `${(value / 1e3).toLocaleString()}k`
  return value.toLocaleString()
}

/**
 * Single-series line chart — the admin dashboard's MRR trend (Laravel draws it
 * with recharts' `LineChart`). Same anatomy as `ColumnChart`: hairline grid,
 * DOM axis labels, a hover/focus tooltip per point and a table twin, so no
 * value is gated behind a pointer.
 *
 * One series only, so no legend: the card title names it.
 */
export function LineChart({
  data,
  seriesLabel,
  xLabel,
  valuePrefix = "",
  height = 200,
  emptyLabel,
  className,
}: {
  data: LinePoint[]
  /** Names the measure in the tooltip and the table header. */
  seriesLabel: string
  /** Header of the first table column. */
  xLabel?: string
  /** Unit prefix for the y-axis ticks, e.g. `$`. */
  valuePrefix?: string
  height?: number
  emptyLabel?: string
  className?: string
}) {
  const { t } = useTranslation()
  const [active, setActive] = useState<number | null>(null)

  if (data.length < 2 || data.every((d) => d.value <= 0)) {
    return <p className="text-muted-foreground text-sm">{emptyLabel ?? t("admin.no_data_period")}</p>
  }

  const count = data.length
  const top = niceMax(Math.max(...data.map((d) => d.value)))
  const ticks = [top, top / 2, 0]

  /** Horizontal position of point `i`, as a 0–1 fraction of the plot width. */
  const fx = (i: number) => i / (count - 1)
  /** Vertical position of a value, as a 0–1 fraction from the top. */
  const fy = (v: number) => 1 - Math.max(v, 0) / top

  const line = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${(fx(i) * W).toFixed(2)},${(fy(d.value) * H).toFixed(2)}`)
    .join(" ")
  const area = `${line} L${W},${H} L0,${H} Z`

  // Every other month, counted back from the newest so the last is always named.
  const labelled = (i: number) => count <= 8 || (count - 1 - i) % 2 === 0
  const last = data[count - 1]

  return (
    <figure className={cn("space-y-3", className)}>
      <div className="flex gap-2">
        {/* Y axis. Tabular figures — these do align vertically. */}
        <div className="relative w-11 shrink-0" style={{ height }}>
          {ticks.map((t, i) => (
            <span
              key={t}
              className="text-muted-foreground absolute right-0 text-[10px] tabular-nums"
              style={{ top: `${(i / (ticks.length - 1)) * 100}%`, transform: "translateY(-50%)" }}
            >
              {valuePrefix}
              {compact(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {ticks.map((t, i) => (
              <span
                key={t}
                aria-hidden
                className="bg-viz-grid absolute inset-x-0 h-px"
                style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
              />
            ))}

            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
              aria-hidden
            >
              {/* Wash under the line, never a saturated block. */}
              <path d={area} fill="var(--viz-1)" fillOpacity={0.1} />
              <path
                d={line}
                fill="none"
                stroke="var(--viz-1)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Crosshair for the active point. */}
            {active !== null && (
              <span
                aria-hidden
                className="bg-foreground/20 absolute inset-y-0 w-px -translate-x-1/2"
                style={{ left: `${fx(active) * 100}%` }}
              />
            )}

            {/* Markers are DOM nodes: inside a stretched SVG a circle turns
             * into an oval. The end point is always marked, the rest on hover. */}
            {data.map((d, i) =>
              i === count - 1 || i === active ? (
                <span
                  key={d.title}
                  aria-hidden
                  className="bg-viz-1 ring-card absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2"
                  style={{ left: `${fx(i) * 100}%`, top: `${fy(d.value) * 100}%` }}
                />
              ) : null
            )}

            {/* Hit targets: a full-height slot per point, far bigger than the mark. */}
            {data.map((d, i) => {
              const half = 0.5 / (count - 1)
              const left = Math.max(0, fx(i) - half)
              const right = Math.min(1, fx(i) + half)
              return (
                <div
                  key={d.title}
                  tabIndex={0}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive((a) => (a === i ? null : a))}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive((a) => (a === i ? null : a))}
                  aria-label={`${d.title}: ${seriesLabel} ${d.display}`}
                  className="focus-visible:ring-ring absolute inset-y-0 rounded-sm outline-none focus-visible:ring-2"
                  style={{ left: `${left * 100}%`, width: `${(right - left) * 100}%` }}
                />
              )
            })}

            {active !== null && (
              <Tooltip point={data[active]} seriesLabel={seriesLabel} ratio={fx(active)} />
            )}
          </div>

          {/* X axis band, sized outside the plot so labels are never clipped. */}
          <div className="relative mt-2 h-4">
            {data.map((d, i) =>
              labelled(i) ? (
                <span
                  key={d.title}
                  className="text-muted-foreground absolute text-[10px] whitespace-nowrap"
                  style={
                    i === 0
                      ? { left: 0 }
                      : i === count - 1
                        ? { right: 0 }
                        : { left: `${fx(i) * 100}%`, transform: "translateX(-50%)" }
                  }
                >
                  {d.label}
                </span>
              ) : null
            )}
          </div>
        </div>
      </div>

      <p className="sr-only">
        {t("admin.chart_summary", { series: seriesLabel, from: data[0].title, to: last.title, value: last.display })}
      </p>

      <details className="group">
        <summary className="text-muted-foreground hover:text-foreground marker:content-[''] cursor-pointer text-xs">
          <span className="group-open:hidden">Show data table</span>
          <span className="hidden group-open:inline">Hide data table</span>
        </summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground sticky top-0">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {xLabel ?? t("admin.col_month")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {seriesLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.title} className="border-t">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">
                    {d.title}
                  </th>
                  <td className="px-3 py-1.5 text-right tabular-nums">{d.display}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

function Tooltip({
  point,
  seriesLabel,
  ratio,
}: {
  point: LinePoint
  seriesLabel: string
  ratio: number
}) {
  // Keep the card inside the plot at both ends rather than letting it overhang.
  const position =
    ratio < 0.15
      ? { left: 0 }
      : ratio > 0.85
        ? { right: 0 }
        : { left: `${ratio * 100}%`, transform: "translateX(-50%)" }

  return (
    <div
      role="status"
      className="bg-popover text-popover-foreground shadow-soft-lg pointer-events-none absolute top-0 z-10 min-w-40 rounded-lg border p-2.5 text-xs"
      style={position}
    >
      <p className="text-muted-foreground mb-1.5">{point.title}</p>
      <p className="flex items-center gap-2">
        <span aria-hidden className="bg-viz-1 h-0.5 w-3 shrink-0 rounded-full" />
        <span className="text-muted-foreground flex-1">{seriesLabel}</span>
        <span className="font-semibold tabular-nums">{point.display}</span>
      </p>
    </div>
  )
}
