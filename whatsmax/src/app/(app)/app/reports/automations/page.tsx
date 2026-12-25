import Link from "next/link"
import { Zap } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import * as analytics from "@/modules/analytics/client-analytics"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { StatCard } from "@/components/dashboard/stat-card"
import { EmptyState } from "@/components/empty-state"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { describeRange, reportRange, type ReportSearchParams } from "@/components/reports/report-range"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.automation_title") }
}

/**
 * Port of Client\Reports\AutomationReportController + Pages/client/Reports/Automation/Index.jsx:
 * from/to range, runs per day by status, overall status breakdown, runs per
 * automation (total/completed/failed), top errors from run logs.
 */
export default async function AutomationsReportPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearchParams>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { range, dateRange } = reportRange(await searchParams)

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("reports.automation_title")} description={t("reports.automation_subtitle")} />
        <PageOverview feature="reports-automations" />
        <EmptyState icon={Zap} title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  const [runsByStatus, perAutomation, topErrors] = await Promise.all([
    analytics.automationRunsByStatus(workspaceId, range),
    analytics.automationRunsPerAutomation(workspaceId, range),
    analytics.automationTopErrors(workspaceId, range),
  ])

  const totalRuns = runsByStatus.totals.reduce((s, t) => s + t.value, 0)
  const completed = runsByStatus.totals.find((t) => t.name === "completed")?.value ?? 0
  const failed = runsByStatus.totals.find((t) => t.name === "failed")?.value ?? 0
  const finished = completed + failed
  const successRate = finished > 0 ? Math.round((completed / finished) * 1000) / 10 : 0

  // Two hues: completed vs everything else; the exact split sits in the breakdown bars.
  const columns = runsByStatus.series.map((row) => {
    const done = Number(row.completed ?? 0)
    const total = runsByStatus.statuses.reduce((s, status) => s + Number(row[status] ?? 0), 0)
    return { date: row.date, completed: done, other: total - done }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("reports.automation_title")}
        description={`${t("reports.automation_subtitle")} · ${describeRange(range)}`}
      />

      <PageOverview feature="reports-automations" />

      <DateRangeFilter from={dateRange.from} to={dateRange.to} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title={t("reports.kpi_automations_run")} value={perAutomation.length.toLocaleString()} />
        <StatCard title={t("reports.col_total_runs")} value={totalRuns.toLocaleString()} />
        <StatCard
          title={t("reports.kpi_success_rate")}
          value={`${successRate}%`}
          hint={t("reports.hint_completed", { count: completed.toLocaleString() })}
        />
        <StatCard title={t("reports.kpi_failed_runs")} value={failed.toLocaleString()} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("reports.runs_per_day")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={columnsFromSeries(columns, ["completed", "other"])}
              series={[
                { key: "completed", label: t("reports.col_completed"), color: "var(--viz-1)" },
                { key: "other", label: t("reports.series_failed_waiting_running"), color: "var(--viz-2)" },
              ]}
              height={220}
              emptyLabel={t("reports.no_automation_runs")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.overall_status")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={runsByStatus.totals.map((row) => ({
                label: t(`reports.status_${row.name}`, { defaultValue: humanize(row.name) }),
                value: row.value,
              }))}
              barClassName="bg-viz-1"
              emptyLabel={t("reports.no_automation_runs")}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.runs_per_automation")}</CardTitle>
        </CardHeader>
        <CardContent>
          {perAutomation.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("reports.no_runs")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.col_automation")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_total_runs")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_completed")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_failed")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {perAutomation.map((row) => (
                  <TableRow key={row.automation_id}>
                    <TableCell className="font-medium">
                      <Link href={`/app/automations/${row.uuid}`} className="hover:underline">
                        {row.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.runs.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.completed.toLocaleString()}</TableCell>
                    <TableCell className="text-destructive text-right tabular-nums">
                      {row.failed.toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.top_errors")}</CardTitle>
        </CardHeader>
        <CardContent>
          {topErrors.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("reports.no_errors_logged")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.col_error")}</TableHead>
                  <TableHead className="w-24 text-right">{t("reports.col_count")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topErrors.map((e, i) => (
                  <TableRow key={i}>
                    <TableCell className="max-w-xl truncate font-mono text-xs" title={e.message}>
                      {e.message}
                    </TableCell>
                    <TableCell className="text-destructive text-right tabular-nums">
                      {e.count.toLocaleString()}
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
