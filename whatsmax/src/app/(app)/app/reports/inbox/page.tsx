import { Inbox } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import * as analytics from "@/modules/analytics/client-analytics"
import { overallMedian } from "@/modules/analytics/client-range"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { StatCard } from "@/components/dashboard/stat-card"
import { EmptyState } from "@/components/empty-state"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BarChart } from "@/components/reports/bar-chart"
import { ColumnChart } from "@/components/charts/column-chart"
import { columnsFromSeries, humanize } from "@/components/charts/series"
import { ExportButton } from "@/components/reports/export-button"
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { describeRange, reportRange, type ReportSearchParams } from "@/components/reports/report-range"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.inbox_title") }
}

function formatSeconds(seconds: number | null): string {
  if (seconds == null) return "—"
  if (seconds < 60) return `${Math.round(seconds)}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`
  return `${(seconds / 3600).toFixed(1)}h`
}

/**
 * Port of Client\Reports\InboxReportController + Pages/client/Reports/Inbox/Index.jsx:
 * from/to range, median first-response + resolution KPIs, opened vs resolved,
 * channel mix, SLA trend (per-day medians), agent leaderboard with CSV.
 * The port adds message in/out totals and keeps the conversations export.
 */
export default async function InboxReportPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearchParams>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { range, dateRange, query } = reportRange(await searchParams)

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("reports.inbox_title")} description={t("reports.inbox_subtitle")} />
        <PageOverview feature="reports-inbox" />
        <EmptyState icon={Inbox} title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  const [overTime, channelMix, leaderboard, firstResponse, resolution, inbound, outbound] =
    await Promise.all([
      analytics.conversationsResolvedOverTime(workspaceId, range),
      analytics.conversationChannelMix(workspaceId, range),
      analytics.agentLeaderboard(workspaceId, range),
      analytics.firstResponseTimes(workspaceId, range),
      analytics.resolutionTimes(workspaceId, range),
      analytics.messageCount(workspaceId, range, "in"),
      analytics.messageCount(workspaceId, range, "out"),
    ])

  const opened = overTime.reduce((s, d) => s + d.opened, 0)
  const resolved = overTime.reduce((s, d) => s + d.resolved, 0)
  const medianFirstResponse = overallMedian(firstResponse)
  const medianResolution = overallMedian(resolution)
  const measured = firstResponse.reduce((s, d) => s + d.count, 0)

  // SLA trend: per-day medians side by side, in minutes so both fit one axis.
  const slaColumns = firstResponse.map((point, i) => ({
    date: point.date,
    first_response: Math.round((point.median_seconds ?? 0) / 60),
    resolution: Math.round((resolution[i]?.median_seconds ?? 0) / 60),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("reports.inbox_title")}
        description={`${t("reports.inbox_subtitle")} · ${describeRange(range)}`}
      >
        <ExportButton href={`/api/app/reports/exports/conversations?${query}`} label={t("reports.export_conversations")} />
      </PageHeader>

      <PageOverview feature="reports-inbox" />

      <DateRangeFilter from={dateRange.from} to={dateRange.to} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={t("reports.median_first_response")}
          value={formatSeconds(medianFirstResponse)}
          hint={t("reports.hint_measured", { count: measured.toLocaleString() })}
        />
        <StatCard
          title={t("reports.median_resolution")}
          value={formatSeconds(medianResolution)}
          hint={t("reports.hint_resolved", { count: resolved.toLocaleString() })}
        />
        <StatCard title={t("reports.kpi_conversations_opened")} value={opened.toLocaleString()} />
        <StatCard
          title={t("reports.kpi_messages")}
          value={(inbound + outbound).toLocaleString()}
          hint={t("reports.hint_in_out", { inbound: inbound.toLocaleString(), outbound: outbound.toLocaleString() })}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("reports.opened_vs_resolved")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              layout="grouped"
              data={columnsFromSeries(overTime, ["opened", "resolved"])}
              series={[
                { key: "opened", label: t("reports.series_opened"), color: "var(--viz-1)" },
                { key: "resolved", label: t("reports.series_resolved"), color: "var(--viz-2)" },
              ]}
              height={220}
              emptyLabel={t("reports.no_conversations_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.channel_mix")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={channelMix.map((c) => ({ label: humanize(c.name), value: c.value }))}
              barClassName="bg-viz-1"
              formatValue={(v) => t("reports.unit_conversations", { count: v.toLocaleString() })}
              emptyLabel={t("reports.no_messages_period")}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.sla_trend_title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ColumnChart
            layout="grouped"
            data={columnsFromSeries(slaColumns, ["first_response", "resolution"])}
            series={[
              { key: "first_response", label: t("reports.series_median_first_response_min"), color: "var(--viz-1)" },
              { key: "resolution", label: t("reports.series_median_resolution_min"), color: "var(--viz-2)" },
            ]}
            height={200}
            emptyLabel={t("reports.no_sla_data")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.agent_leaderboard")}</CardTitle>
          <CardAction>
            <ExportButton
              href={`/api/app/reports/exports/agent-leaderboard?${query}`}
              label={t("contacts_page.export_csv")}
            />
          </CardAction>
        </CardHeader>
        <CardContent>
          {leaderboard.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("reports.no_assigned_conversations")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.col_agent")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_conversations_handled")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_avg_first_response")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaderboard.map((row) => (
                  <TableRow key={row.user_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.handled.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.avg_first_response_min != null ? t("reports.unit_min", { count: row.avg_first_response_min }) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
