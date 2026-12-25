"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"

const STATUSES = ["queued", "sent", "delivered", "read", "failed"] as const

/**
 * Recipient status `<select>` on the campaign report — `applyFilter()` in
 * Reports/Campaign/Show.jsx. Writes `?status=` and drops `page` so the list
 * restarts from the first page of the new filter.
 */
export function RecipientStatusFilter({ value }: { value: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  return (
    <select
      aria-label={t("reports.filter_recipients_by_status")}
      value={value}
      onChange={(event) => {
        const params = new URLSearchParams(searchParams.toString())
        if (event.target.value) params.set("status", event.target.value)
        else params.delete("status")
        params.delete("page")
        const query = params.toString()
        router.push(query ? `${pathname}?${query}` : pathname)
      }}
      className="border-input bg-background focus-visible:ring-ring h-8 rounded-md border px-2 text-xs outline-none focus-visible:ring-2"
    >
      <option value="">{t("reports.all_statuses")}</option>
      {STATUSES.map((status) => (
        <option key={status} value={status}>
          {t(`reports.status_${status}`)}
        </option>
      ))}
    </select>
  )
}
