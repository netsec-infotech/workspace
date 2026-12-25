"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * From/to day pickers for the report pages — the DatePicker pair + "Apply"
 * button in the Pages/client/Reports/<report>/Index.jsx screens. Applying writes `?from=&to=`
 * (YYYY-MM-DD) to the URL; the RSC page re-reads them through `resolveRange`,
 * so every widget and the CSV export on the page describe the same window.
 */
export function DateRangeFilter({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [draft, setDraft] = useState({ from, to })

  function apply(next: { from: string; to: string }) {
    const params = new URLSearchParams(searchParams.toString())
    params.set("from", next.from)
    params.set("to", next.to)
    // A new window restarts any paginated list on the page.
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  function preset(days: number) {
    const end = new Date()
    const start = new Date()
    start.setDate(end.getDate() - (days - 1))
    const next = { from: dayKey(start), to: dayKey(end) }
    setDraft(next)
    apply(next)
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (draft.from && draft.to) apply(draft)
      }}
    >
      <div className="flex items-end gap-1.5">
        <div className="space-y-1">
          <Label htmlFor="report-from" className="text-muted-foreground text-xs">
            {t("reports.from")}
          </Label>
          <Input
            id="report-from"
            type="date"
            value={draft.from}
            max={draft.to || undefined}
            onChange={(event) => setDraft((d) => ({ ...d, from: event.target.value }))}
            className="h-8 w-36 text-xs"
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="report-to" className="text-muted-foreground text-xs">
            {t("reports.to")}
          </Label>
          <Input
            id="report-to"
            type="date"
            value={draft.to}
            min={draft.from || undefined}
            onChange={(event) => setDraft((d) => ({ ...d, to: event.target.value }))}
            className="h-8 w-36 text-xs"
            required
          />
        </div>
        <Button type="submit" size="sm" className="h-8">
          {t("reports.apply")}
        </Button>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label={t("reports.quick_ranges")}>
        {[7, 30, 90].map((days) => (
          <Button
            key={days}
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground h-8 px-2 text-xs"
            onClick={() => preset(days)}
          >
            {t(`dashboard.range_${days}d`)}
          </Button>
        ))}
      </div>
    </form>
  )
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}
