"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

export type ColumnSeries = {
  key: string
  label: string
  /** A CSS colour — pass a `--viz-*` token, never a raw hex. */
  color: string
}

export type ColumnDatum = {
  /** Short axis label, e.g. `09-14`. */
  label: string
  /** Full label for the tooltip and table, e.g. `14 Sep 2026`. */
  title: string
  /** One value per series, in the same order as `series`. */
  values: number[]
}

/** Round a max up to a readable axis top (1 / 2 / 2.5 / 5 × a power of ten). */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * magnitude) return step * magnitude
  }
  return 10 * magnitude
}

/** Pick roughly eight evenly spread ticks, always including first and last. */
function axisTicks(count: number): Set<number> {
  const step = Math.max(1, Math.ceil(count / 8))
  const out = new Set<number>()
  for (let i = 0; i < count; i += step) out.add(i)
  out.add(count - 1)
  return out
}

/**
 * Column chart for a daily series, with a per-column hover/focus tooltip and a
 * table twin so no value is gated behind a pointer.
 *
 * `layout="stacked"` (default) is for parts of a whole — inbound + outbound,
 * prompt + completion. `layout="grouped"` puts the series side by side for
 * measures that are compared, not summed (opened vs resolved): stacking those
 * would draw a total that means nothing.
 *
 * One or two series only. Three would need a third categorical hue, and the
 * brand has no third step that clears the CVD floor against these two — fold
 * the tail into an "Other" series or facet instead of adding a colour.
 */
export function ColumnChart({
  data,
  series,
  layout = "stacked",
  height = 176,
  emptyLabel,
  className,
}: {
  data: ColumnDatum[]
  series: ColumnSeries[]
  layout?: "stacked" | "grouped"
  height?: number
  emptyLabel?: string
  className?: string
}) {
  const { t } = useTranslation()
  const [active, setActive] = useState<number | null>(null)

  const totals = data.map((d) => d.values.reduce((s, v) => s + v, 0))
  const grandTotal = totals.reduce((s, v) => s + v, 0)

  if (data.length === 0 || grandTotal === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {emptyLabel ?? t("dashboard.no_activity_period")}
      </p>
    )
  }

  const grouped = layout === "grouped"
  const top = niceMax(
    grouped ? Math.max(...data.map((d) => Math.max(0, ...d.values))) : Math.max(...totals)
  )
  const ticks = [top, top / 2, 0]
  const labelled = axisTicks(data.length)

  return (
    <figure className={cn("space-y-3", className)}>
      {series.length > 1 && (
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {series.map((s) => (
            <span
              key={s.key}
              className="text-muted-foreground flex items-center gap-1.5 text-xs"
            >
              <span
                aria-hidden
                className="size-2.5 rounded-[2px]"
                style={{ background: s.color }}
              />
              {s.label}
            </span>
          ))}
        </figcaption>
      )}

      <div className="flex gap-2">
        {/* Y axis. Tabular figures — these do align vertically. */}
        <div className="relative w-9 shrink-0" style={{ height }}>
          {ticks.map((t, i) => (
            <span
              key={t}
              className="text-muted-foreground absolute right-0 text-[10px] tabular-nums"
              style={{ top: `${(i / (ticks.length - 1)) * 100}%`, transform: "translateY(-50%)" }}
            >
              {t >= 1000 ? `${(t / 1000).toLocaleString()}k` : t.toLocaleString()}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {/* Hairline grid, one step off the surface, solid. */}
            {ticks.map((t, i) => (
              <span
                key={t}
                aria-hidden
                className="bg-viz-grid absolute inset-x-0 h-px"
                style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex items-end">
              {data.map((d, i) => {
                const lastPainted = d.values.reduce(
                  (acc, v, idx) => (v > 0 ? idx : acc),
                  -1
                )
                return (
                  <div
                    key={d.title}
                    tabIndex={0}
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive((a) => (a === i ? null : a))}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive((a) => (a === i ? null : a))}
                    aria-label={`${d.title}: ${series
                      .map((s, si) => `${s.label} ${d.values[si].toLocaleString()}`)
                      .join(", ")}`}
                    className={cn(
                      "focus-visible:ring-ring flex h-full min-w-0 flex-1 items-end justify-center rounded-sm px-px transition-colors outline-none focus-visible:ring-2",
                      active === i && "bg-foreground/5"
                    )}
                  >
                    {grouped ? (
                      // Side by side, each bar on the shared baseline.
                      <div className="flex h-full w-full max-w-8 items-end justify-center gap-[2px]">
                        {series.map((s, si) => (
                          <div
                            key={s.key}
                            className="min-w-0 flex-1 rounded-t-[3px]"
                            style={{
                              height: `${(Math.max(0, d.values[si]) / top) * 100}%`,
                              background: s.color,
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      // 2px gaps between stacked segments; cap the bar so a wide
                      // slot keeps its air instead of growing a fat block.
                      <div className="flex h-full w-full max-w-6 flex-col-reverse justify-start gap-[2px]">
                        {series.map((s, si) => {
                          const v = d.values[si]
                          if (v <= 0) return null
                          return (
                            <div
                              key={s.key}
                              className={cn(
                                "w-full shrink-0",
                                si === lastPainted && "rounded-t-[4px]"
                              )}
                              style={{
                                height: `${(v / top) * 100}%`,
                                background: s.color,
                              }}
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {active !== null && (
              <Tooltip
                datum={data[active]}
                series={series}
                total={grouped ? null : totals[active]}
                index={active}
                count={data.length}
              />
            )}
          </div>

          {/* X axis band, sized outside the plot so labels are never clipped. */}
          <div className="relative mt-2 h-4">
            {data.map((d, i) =>
              labelled.has(i) ? (
                <span
                  key={d.title}
                  className="text-muted-foreground absolute text-[10px] whitespace-nowrap"
                  style={
                    i === 0
                      ? { left: 0 }
                      : i === data.length - 1
                        ? { right: 0 }
                        : {
                            left: `${((i + 0.5) / data.length) * 100}%`,
                            transform: "translateX(-50%)",
                          }
                  }
                >
                  {d.label}
                </span>
              ) : null
            )}
          </div>
        </div>
      </div>

      <details className="group">
        <summary className="text-muted-foreground hover:text-foreground marker:content-[''] cursor-pointer text-xs">
          <span className="group-open:hidden">{t("dashboard.show_data_table")}</span>
          <span className="hidden group-open:inline">{t("dashboard.hide_data_table")}</span>
        </summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground sticky top-0">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {t("client.date")}
                </th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="px-3 py-2 text-right font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.title} className="border-t">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">
                    {d.title}
                  </th>
                  {series.map((s, si) => (
                    <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">
                      {d.values[si].toLocaleString()}
                    </td>
                  ))}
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
  datum,
  series,
  total,
  index,
  count,
}: {
  datum: ColumnDatum
  series: ColumnSeries[]
  /** Null when the series are compared rather than summed (grouped layout). */
  total: number | null
  index: number
  count: number
}) {
  const { t } = useTranslation()
  // Keep the card inside the plot at both ends rather than letting it overhang.
  const ratio = (index + 0.5) / count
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
      <p className="text-muted-foreground mb-1.5">{datum.title}</p>
      <ul className="space-y-1">
        {series.map((s, si) => (
          <li key={s.key} className="flex items-center gap-2">
            {/* Line key, not a filled box — at this density a block is too loud. */}
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ background: s.color }}
            />
            <span className="text-muted-foreground flex-1">{s.label}</span>
            <span className="font-semibold tabular-nums">
              {datum.values[si].toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
      {series.length > 1 && total !== null && (
        <p className="mt-1.5 flex items-center justify-between border-t pt-1.5">
          <span className="text-muted-foreground">{t("dashboard.total")}</span>
          <span className="font-semibold tabular-nums">{total.toLocaleString()}</span>
        </p>
      )}
    </div>
  )
}
