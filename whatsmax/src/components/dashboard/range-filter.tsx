"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { RANGE_OPTIONS, type RangeDays } from "@/components/dashboard/range"

/**
 * Date-range presets for the dashboard. One row, above everything it scopes —
 * every tile, chart and list below re-reads the same `range`, so the numbers on
 * the page always describe the same window.
 */
export function RangeFilter({ value }: { value: RangeDays }) {
  const { t } = useTranslation()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const href = (days: RangeDays) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set("range", String(days))
    return `${pathname}?${next.toString()}`
  }

  return (
    <div
      className="bg-card inline-flex items-center gap-0.5 rounded-lg border p-0.5"
      role="group"
      aria-label={t("dashboard.date_range")}
    >
      {RANGE_OPTIONS.map((days) => {
        const selected = days === value
        return (
          <Link
            key={days}
            href={href(days)}
            scroll={false}
            aria-current={selected ? "true" : undefined}
            className={cn(
              "focus-visible:ring-ring rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2",
              selected
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t(`dashboard.range_${days}d`)}
          </Link>
        )
      })}
    </div>
  )
}
