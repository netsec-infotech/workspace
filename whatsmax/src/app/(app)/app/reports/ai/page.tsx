import { Bot } from "lucide-react"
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
import { columnsFromSeries } from "@/components/charts/series"
import { ExportButton } from "@/components/reports/export-button"
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { describeRange, reportRange, type ReportSearchParams } from "@/components/reports/report-range"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.ai_title") }
}

/**
 * Port of Client\Reports\AiReportController + Pages/client/Reports/Ai/Index.jsx:
 * from/to range, KPIs (tokens, cost, latency, error rate), tokens per day
 * (prompt/completion), tokens by model, top chatbots. The port keeps its
 * runs-by-status breakdown and the CSV export, which now honours the range.
 */
export default async function AiReportPage({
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
        <PageHeader title={t("reports.ai_title")} description={t("reports.ai_subtitle")} />
        <PageOverview feature="reports-ai" />
        <EmptyState icon={Bot} title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  const [kpis, tokensByDay, tokensByModel, topChatbots] = await Promise.all([
    analytics.aiKpis(workspaceId, range),
    analytics.aiUsageByDay(workspaceId, range),
    analytics.aiUsageByModel(workspaceId, range),
    analytics.topChatbots(workspaceId, range),
  ])

  const modelBars = tokensByModel.map((m) => ({ label: m.name, value: m.value }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("reports.ai_title")}
        description={`${t("reports.ai_subtitle")} · ${describeRange(range)}`}
      >
        <ExportButton href={`/api/app/reports/exports/ai-runs?${query}`} label={t("reports.export_ai_runs")} />
      </PageHeader>

      <PageOverview feature="reports-ai" />

      <DateRangeFilter from={dateRange.from} to={dateRange.to} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={t("reports.kpi_total_tokens")}
          value={kpis.total_tokens.toLocaleString()}
          hint={t("reports.hint_prompt_completion", {
            prompt: kpis.prompt_tokens.toLocaleString(),
            completion: kpis.completion_tokens.toLocaleString(),
          })}
        />
        <StatCard
          title={t("reports.kpi_est_cost")}
          value={`$${(kpis.total_cost_cents / 100).toFixed(2)}`}
          hint={t("reports.hint_runs", { count: kpis.total_runs.toLocaleString() })}
        />
        <StatCard title={t("reports.kpi_avg_latency")} value={t("reports.unit_ms", { count: kpis.avg_latency_ms.toLocaleString() })} />
        <StatCard
          title={t("reports.kpi_error_rate")}
          value={`${kpis.error_rate}%`}
          hint={t("reports.hint_failed_runs", { count: kpis.failed_runs.toLocaleString() })}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("reports.tokens_per_day")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={columnsFromSeries(tokensByDay, ["prompt", "completion"])}
              series={[
                { key: "prompt", label: t("client.chart_prompt"), color: "var(--viz-1)" },
                { key: "completion", label: t("client.chart_completion"), color: "var(--viz-2)" },
              ]}
              height={220}
              emptyLabel={t("reports.no_ai_usage")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.tokens_by_model")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={modelBars}
              barClassName="bg-viz-1"
              formatValue={(v) => t("reports.unit_tokens", { count: v.toLocaleString() })}
              emptyLabel={t("reports.no_ai_usage")}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.top_chatbots")}</CardTitle>
        </CardHeader>
        <CardContent>
          {topChatbots.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("reports.no_ai_runs")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.col_chatbot")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_runs")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_tokens")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_avg_latency")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topChatbots.map((row) => (
                  <TableRow key={row.chatbot_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.runs.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.tokens.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{t("reports.unit_ms", { count: row.avg_latency_ms.toLocaleString() })}</TableCell>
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
