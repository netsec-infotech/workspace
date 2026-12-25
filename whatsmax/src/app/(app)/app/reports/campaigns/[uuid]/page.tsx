import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Clock } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { updateCampaignTotals } from "@/modules/broadcasting/services/totals"
import * as analytics from "@/modules/analytics/client-analytics"
import { PageHeader } from "@/components/page-header"
import { EmptyState } from "@/components/empty-state"
import { StatCard } from "@/components/dashboard/stat-card"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BarChart } from "@/components/reports/bar-chart"
import { FunnelBars } from "@/components/charts/funnel-bars"
import { ColumnChart } from "@/components/charts/column-chart"
import { StatusBadge } from "@/components/reports/status-badge"
import { ExportButton } from "@/components/reports/export-button"
import { RecipientStatusFilter } from "@/components/reports/recipient-status-filter"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.campaign_report") }
}

const PER_PAGE = 50
const RECIPIENT_STATUSES = ["queued", "sent", "delivered", "read", "failed"] as const
type RecipientStatus = (typeof RECIPIENT_STATUSES)[number]

/** `humanSeconds()` in Reports/Campaign/Show.jsx. */
function humanSeconds(seconds: number): string {
  if (!seconds || seconds <= 0) return "—"
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ${seconds % 60}s`
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return `${h}h ${m}m`
}

function contactName(contact: {
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
} | null, contactId: number): string {
  const name = [contact?.first_name, contact?.last_name].filter(Boolean).join(" ").trim()
  return name || contact?.phone_e164 || contact?.email || `#${contactId}`
}

const stamp = (d: Date | null) =>
  d ? d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"

/**
 * Per-campaign report — port of Client\Reports\CampaignReportController +
 * Pages/client/Reports/Campaign/Show.jsx: KPIs (total, delivered/read/failed/
 * clicked %, opted out), status-transition lag, delivery funnel, delivery over
 * time (hourly), failed reasons, recipients table with status filter and
 * 50-row pagination, CSV export.
 */
export default async function CampaignReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ uuid: string }>
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  const query = await searchParams

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("reports.campaign_report")} />
        <EmptyState title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  // Workspace-scoped lookup — a campaign from another tenant is a 404, not a leak.
  const campaign = await prisma.campaign.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true, uuid: true, name: true, channel: true, status: true, created_at: true },
  })
  if (!campaign) notFound()

  // Make sure the totals on the campaign row reflect the latest recipient data.
  await updateCampaignTotals(campaign.id)

  const status = (RECIPIENT_STATUSES as readonly string[]).includes(query.status ?? "")
    ? (query.status as RecipientStatus)
    : null
  const page = Math.max(1, Math.floor(Number(query.page) || 1))
  const where = { campaign_id: campaign.id, ...(status ? { status } : {}) }

  const [kpis, funnel, deliveryOverTime, failedReasons, lag, recipientTotal, recipientRows] =
    await Promise.all([
      analytics.campaignKpis(campaign.id),
      analytics.campaignFunnel(campaign.id),
      analytics.campaignDeliveryOverTime(campaign.id),
      analytics.campaignFailedReasons(campaign.id),
      analytics.campaignDeliveryLag(campaign.id),
      prisma.campaignRecipient.count({ where }),
      prisma.campaignRecipient.findMany({
        where,
        orderBy: { updated_at: "desc" },
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
        select: {
          id: true,
          contact_id: true,
          status: true,
          sent_at: true,
          delivered_at: true,
          read_at: true,
          failed_reason: true,
        },
      }),
    ])

  // CampaignRecipient has no relation to Contact in the schema — resolve names in one query.
  const contactIds = [...new Set(recipientRows.map((r) => r.contact_id))]
  const contacts = contactIds.length
    ? await prisma.contact.findMany({
        where: { id: { in: contactIds }, workspace_id: workspaceId },
        select: { id: true, first_name: true, last_name: true, phone_e164: true, email: true },
      })
    : []
  const contactById = new Map(contacts.map((c) => [c.id, c]))

  const lastPage = Math.max(1, Math.ceil(recipientTotal / PER_PAGE))
  const pageHref = (n: number) => {
    const p = new URLSearchParams()
    if (status) p.set("status", status)
    if (n > 1) p.set("page", String(n))
    const qs = p.toString()
    return `/app/reports/campaigns/${campaign.uuid}${qs ? `?${qs}` : ""}`
  }

  const hasLag = lag.sent_to_delivered > 0 || lag.delivered_to_read > 0 || lag.sent_to_read > 0
  const hourly = deliveryOverTime.map((h) => ({
    label: h.hour.slice(5, 13),
    title: h.hour,
    values: [h.sent, h.delivered],
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={campaign.name}
        description={t("reports.campaign_report_subtitle", {
          channel: campaign.channel,
          date: campaign.created_at.toLocaleDateString(),
        })}
      >
        <Button asChild variant="ghost" size="sm">
          <Link href={`/app/campaigns/${campaign.uuid}`}>
            <ArrowLeft className="mr-1.5 size-4" aria-hidden /> {t("campaign.col_campaign")}
          </Link>
        </Button>
        <ExportButton
          href={`/api/app/reports/exports/campaign-recipients/${campaign.uuid}${status ? `?status=${status}` : ""}`}
        />
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <StatCard title={t("reports.kpi_total_recipients")} value={kpis.total.toLocaleString()} />
        <StatCard
          title={t("reports.kpi_delivered")}
          value={`${kpis.delivered_pct}%`}
          hint={t("reports.hint_of_total", { count: kpis.delivered.toLocaleString(), total: kpis.total.toLocaleString() })}
        />
        <StatCard title={t("reports.kpi_read")} value={`${kpis.read_pct}%`} hint={t("reports.hint_read", { count: kpis.read.toLocaleString() })} />
        <StatCard title={t("reports.kpi_failed")} value={`${kpis.failed_pct}%`} hint={t("reports.hint_failed", { count: kpis.failed.toLocaleString() })} />
        <StatCard title={t("reports.kpi_clicked")} value={`${kpis.clicked_pct}%`} hint={t("reports.hint_clicks", { count: kpis.clicked.toLocaleString() })} />
        <StatCard
          title={t("reports.kpi_opted_out")}
          value={kpis.opted_out.toLocaleString()}
          hint={t("reports.hint_pct_of_recipients", { pct: kpis.opted_out_pct })}
        />
      </div>

      {hasLag && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="size-4" aria-hidden /> {t("reports.status_timeline")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <LagTile label={t("reports.lag_sent_to_delivered")} value={lag.sent_to_delivered} />
            <LagTile label={t("reports.lag_delivered_to_read")} value={lag.delivered_to_read} />
            <LagTile label={t("reports.lag_sent_to_read")} value={lag.sent_to_read} />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.delivery_funnel")}</CardTitle>
          </CardHeader>
          <CardContent>
            <FunnelBars
              stages={funnel.map((f) => ({
                label: t(`reports.status_${f.name.toLowerCase()}`, { defaultValue: f.name }),
                value: f.value,
              }))}
              emptyLabel={t("reports.no_delivery_data")}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("reports.delivery_over_time")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              layout="grouped"
              data={hourly}
              series={[
                { key: "sent", label: t("reports.series_sent"), color: "var(--viz-1)" },
                { key: "delivered", label: t("reports.series_delivered"), color: "var(--viz-2)" },
              ]}
              height={220}
              emptyLabel={t("reports.no_timeseries")}
            />
            {deliveryOverTime.some((h) => h.read > 0) && (
              <details className="group mt-3">
                <summary className="text-muted-foreground hover:text-foreground marker:content-[''] cursor-pointer text-xs">
                  <span className="group-open:hidden">{t("reports.show_reads_per_hour")}</span>
                  <span className="hidden group-open:inline">{t("reports.hide_reads_per_hour")}</span>
                </summary>
                <div className="mt-2 max-h-56 overflow-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-muted-foreground sticky top-0">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left font-medium">{t("reports.col_hour")}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{t("reports.series_sent")}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{t("reports.series_delivered")}</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">{t("reports.series_read")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deliveryOverTime.map((h) => (
                        <tr key={h.hour} className="border-t">
                          <th scope="row" className="px-3 py-1.5 text-left font-normal">{h.hour}</th>
                          <td className="px-3 py-1.5 text-right tabular-nums">{h.sent.toLocaleString()}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{h.delivered.toLocaleString()}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{h.read.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.failed_reasons")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={failedReasons.map((r) => ({ label: r.name, value: r.value }))}
              barClassName="bg-destructive"
              emptyLabel={t("reports.no_failures")}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("reports.recipients")}</CardTitle>
            <CardAction>
              <RecipientStatusFilter value={status ?? ""} />
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            {recipientRows.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("reports.no_recipients")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("contacts_page.contact_alt")}</TableHead>
                    <TableHead>{t("reports.col_status")}</TableHead>
                    <TableHead>{t("reports.col_sent_at")}</TableHead>
                    <TableHead>{t("reports.col_delivered_at")}</TableHead>
                    <TableHead>{t("reports.col_read_at")}</TableHead>
                    <TableHead>{t("reports.col_reason")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recipientRows.map((r) => {
                    const contact = contactById.get(r.contact_id) ?? null
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          <div className="font-medium">{contactName(contact, r.contact_id)}</div>
                          <div className="text-muted-foreground text-xs">
                            {contact?.phone_e164 || contact?.email || ""}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={r.status} />
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">{stamp(r.sent_at)}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">{stamp(r.delivered_at)}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">{stamp(r.read_at)}</TableCell>
                        <TableCell
                          className="text-muted-foreground max-w-xs truncate text-xs"
                          title={r.failed_reason ?? ""}
                        >
                          {r.failed_reason ?? "—"}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}

            {lastPage > 1 && (
              <nav
                aria-label={t("reports.recipients_pagination")}
                className="text-muted-foreground flex items-center justify-between text-xs"
              >
                <span>
                  {t("reports.page_of", { current: page, total: lastPage })} ·{" "}
                  {t("reports.count_recipients", { count: recipientTotal.toLocaleString() })}
                </span>
                <span className="flex gap-3">
                  {page > 1 && (
                    <Link href={pageHref(page - 1)} className="hover:underline">
                      {t("common.previous")}
                    </Link>
                  )}
                  {page < lastPage && (
                    <Link href={pageHref(page + 1)} className="hover:underline">
                      {t("common.next")}
                    </Link>
                  )}
                </span>
              </nav>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function LagTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{humanSeconds(value)}</p>
    </div>
  )
}
