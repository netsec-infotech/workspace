"use client"

import Link from "next/link"
import { useTranslation } from "react-i18next"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * CSV download link for a report page — the Next.js counterpart of the Laravel
 * `reports.exports.*` routes. A plain anchor rather than a fetch: the browser
 * handles the Content-Disposition download and the response streams.
 */
export function ExportButton({ href, label }: { href: string; label?: string }) {
  const { t } = useTranslation()
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href} prefetch={false} download>
        <Download className="mr-1.5 h-4 w-4" />
        {label ?? t("contacts_page.export_csv")}
      </Link>
    </Button>
  )
}
