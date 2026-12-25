"use client"

import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

export type SparkPoint = {
  /** Human label for the point — used by the accessible summary, not drawn. */
  label: string
  value: number
}

/** Plot box in user units. The SVG stretches to its container on both axes. */
const W = 200
const H = 32
/** Vertical inset so the 2px stroke and the end dot never clip at the edges. */
const PAD = 3

/**
 * Single-series trend line for a stat tile. Deliberately chrome-free: no axis,
 * no gridlines, no per-point labels — the tile's value carries the number and
 * the line carries only the shape.
 *
 * The SVG scales with `preserveAspectRatio="none"`, which would smear a 2px
 * stroke into an oval, so the path opts out with `vector-effect` and the end
 * dot is a DOM element positioned over the box rather than an SVG circle.
 */
export function Sparkline({
  data,
  className,
  /** Ring colour of the end dot — must match the surface it sits on. */
  ringClassName = "ring-card",
}: {
  data: SparkPoint[]
  className?: string
  ringClassName?: string
}) {
  const { t } = useTranslation()
  if (data.length < 2) return null

  const max = data.reduce((m, d) => Math.max(m, d.value), 0) || 1
  const x = (i: number) => (i / (data.length - 1)) * W
  const y = (v: number) => PAD + (1 - v / max) * (H - PAD * 2)

  const line = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(2)},${y(d.value).toFixed(2)}`)
    .join(" ")
  const area = `${line} L${W},${H} L0,${H} Z`

  const last = data[data.length - 1]
  const first = data[0]
  const dotTop = (y(last.value) / H) * 100

  return (
    <div
      className={cn("relative h-8 w-full", className)}
      role="img"
      aria-label={t("dashboard.sparkline_label", {
        from: first.label,
        to: last.label,
        value: last.value.toLocaleString(),
      })}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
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
      <span
        aria-hidden
        className={cn(
          "bg-viz-1 absolute size-2 -translate-y-1/2 rounded-full ring-2",
          ringClassName
        )}
        style={{ top: `${dotTop}%`, right: "1px" }}
      />
    </div>
  )
}
