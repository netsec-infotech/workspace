"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Download, FileArchive, Loader2, Shield } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { useTimezone } from "@/components/layouts/timezone-provider"
import { formatInTz } from "@/lib/format-tz"

/**
 * Settings → Data export — port of Pages/client/Settings/DataExport.jsx:
 * "what's included", privacy note, request button, plus the latest export link
 * (from the export-ready notification) so the user does not need the email.
 */
export function DataExportClient({
  hasWorkspace,
  latestExport,
}: {
  hasWorkspace: boolean
  latestExport: {
    generated_at: string
    download_url: string | null
    expires_at: string | null
    /** Computed server-side so the render stays pure. */
    expired: boolean
  } | null
}) {
  const { t } = useTranslation()
  const timezone = useTimezone()
  const [requesting, setRequesting] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const expired = latestExport?.expired ?? false

  async function requestExport(e: React.FormEvent) {
    e.preventDefault()
    setRequesting(true)
    const res = await fetch("/api/app/settings/data-export", { method: "POST" })
    const body = await res.json().catch(() => ({}))
    setRequesting(false)
    if (!res.ok) {
      toast.error(body?.message || t("data_export.request_failed"))
      return
    }
    setStatus(body?.message || t("data_export.generating"))
    toast.success(t("data_export.requested"))
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title={t("data_export.export_your_data")}
        description={t("data_export.subtitle")}
      />

      {status && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {status}
        </div>
      )}

      <Card>
        <CardContent className="space-y-5 p-6">
          <div className="flex items-start gap-4">
            <div className="bg-primary/10 text-primary mt-0.5 shrink-0 rounded-lg p-2.5">
              <FileArchive className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">{t("data_export.whats_included")}</h2>
              <ul className="text-muted-foreground mt-2 list-inside list-disc space-y-1 text-sm">
                <li>{t("data_export.contacts_segments")}</li>
                <li>{t("data_export.conversations")}</li>
                <li>{t("data_export.ai_runs")}</li>
                <li>{t("data_export.campaigns")}</li>
                <li>{t("data_export.automations")}</li>
                <li>{t("data_export.audit_log")}</li>
                <li>{t("data_export.social_posts")}</li>
                <li>{t("data_export.manifest")}</li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="bg-muted text-muted-foreground mt-0.5 shrink-0 rounded-lg p-2.5">
              <Shield className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">{t("data_export.privacy_security")}</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {t("data_export.privacy_security_desc")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {latestExport && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <div>
              <p className="font-medium">{t("data_export.latest_export")}</p>
              <p className="text-muted-foreground text-xs">
                {t("data_export.generated_at", { date: formatInTz(latestExport.generated_at, timezone) })}
                {latestExport.expires_at &&
                  ` · ${expired ? t("data_export.expired") : t("data_export.expires_at", { date: formatInTz(latestExport.expires_at, timezone) })}`}
              </p>
            </div>
            {latestExport.download_url && !expired && (
              <Button variant="outline" size="sm" asChild>
                <a href={latestExport.download_url}>
                  <Download className="mr-2 size-4" /> {t("data_export.download_zip")}
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <form onSubmit={requestExport}>
        <Button type="submit" disabled={requesting || !hasWorkspace}>
          {requesting ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <Download className="mr-2 size-4" />
          )}
          {requesting ? t("data_export.requesting") : t("data_export.request_export")}
        </Button>
      </form>

      <Link
        href="/app/settings"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> {t("settings.back_to_settings")}
      </Link>
    </div>
  )
}
