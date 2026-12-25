import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  XCircle,
  Zap,
} from "lucide-react"
import { requirePermissionPage } from "@/lib/rbac"
import { collectAiStats } from "@/modules/ai/services/admin-stats"
import { StatCard } from "@/components/dashboard/stat-card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { ColumnChart } from "@/components/charts/column-chart"
import { columnsFromSeries, sparkFromSeries } from "@/components/charts/series"
import { BarChart } from "@/components/reports/bar-chart"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export const metadata = { title: "AI Dashboard" }

const PROVIDERS = [
  { key: "openai", label: "OpenAI" },
  { key: "anthropic", label: "Anthropic" },
  { key: "gemini", label: "Google Gemini" },
] as const

const DOC_STATUSES = [
  { key: "indexed", label: "Indexed" },
  { key: "pending", label: "Pending" },
  { key: "indexing", label: "Indexing" },
  { key: "error", label: "Error" },
] as const

function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n)
}

function compactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function StatusLine({
  ok,
  label,
  sublabel,
}: {
  ok: boolean
  label: string
  sublabel?: string | null
}) {
  return (
    <div className="flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
      ) : (
        <XCircle className="text-destructive mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {sublabel && <p className="text-muted-foreground truncate text-xs">{sublabel}</p>}
      </div>
    </div>
  )
}

/** Port of resources/js/Pages/Admin/AI/Dashboard.jsx (permission: view_settings). */
export default async function AdminAiDashboardPage() {
  await requirePermissionPage("view_settings")
  const stats = await collectAiStats()

  const usage = stats.usage_30d
  const errorRate =
    usage.total_runs > 0 ? ((usage.error_runs / usage.total_runs) * 100).toFixed(1) : "0"
  const docTotal = Object.values(stats.document_stats).reduce((a, b) => a + b, 0)
  const docIndexed = stats.document_stats.indexed ?? 0
  const qdrant = stats.qdrant

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Dashboard"
        description="AI provider health, vector store status and usage across all workspaces."
      />

      <PageOverview feature="admin-ai" />

      {/* Top stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Tokens used (30d)"
          value={compactTokens(usage.total_tokens)}
          icon={Zap}
          hint={`${formatNumber(usage.total_runs)} runs`}
          trend={sparkFromSeries(stats.daily_usage_14d, ["tokens"])}
        />
        <StatCard
          title="Avg latency"
          value={`${formatNumber(usage.avg_latency_ms)} ms`}
          icon={Activity}
          hint={`${errorRate}% error rate (${formatNumber(usage.error_runs)} failed)`}
        />
        <StatCard
          title="Chatbots"
          value={formatNumber(stats.chatbot_count)}
          icon={Bot}
          hint={`${formatNumber(stats.active_chatbot_count)} active`}
        />
        <StatCard
          title="Knowledge bases"
          value={formatNumber(stats.kb_count)}
          icon={BookOpen}
          hint={`${formatNumber(docIndexed)}/${formatNumber(docTotal)} docs indexed`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Provider distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="h-4 w-4" /> AI providers
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {PROVIDERS.map((p) => {
              const count = stats.provider_stats[p.key] ?? 0
              return (
                <div key={p.key} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {count > 0 ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                    ) : (
                      <AlertTriangle className="text-muted-foreground/50 h-4 w-4" />
                    )}
                    <span className="text-sm">{p.label}</span>
                  </div>
                  {count > 0 ? (
                    <Badge variant="secondary">
                      {formatNumber(count)} {count === 1 ? "workspace" : "workspaces"}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground text-xs">Not configured</span>
                  )}
                </div>
              )
            })}
            <p className="text-muted-foreground border-t pt-3 text-xs">
              <span className="text-foreground font-medium">
                {formatNumber(stats.configured_workspaces)}
              </span>{" "}
              {stats.configured_workspaces === 1 ? "workspace has" : "workspaces have"} at least
              one AI provider enabled.
            </p>
          </CardContent>
        </Card>

        {/* Vector store */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4" /> Vector store
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <StatusLine
              ok
              label="MySQL (always active)"
              sublabel="Embeddings are stored as JSON and searched with cosine similarity."
            />
            <StatusLine
              ok={qdrant.configured && qdrant.healthy}
              label={
                qdrant.configured
                  ? qdrant.healthy
                    ? "Qdrant connected"
                    : "Qdrant unreachable"
                  : "Qdrant not configured"
              }
              sublabel={
                qdrant.configured
                  ? qdrant.url
                  : "Add a Qdrant URL under Integrations to enable it."
              }
            />
            {!qdrant.configured && (
              <p className="text-muted-foreground border-t pt-3 text-xs">
                Without Qdrant, similarity search falls back to MySQL — fine up to roughly 50k
                chunks.
              </p>
            )}
            {qdrant.configured && !qdrant.healthy && (
              <p className="text-muted-foreground border-t pt-3 text-xs">
                Search is served from MySQL until Qdrant responds again.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Document status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4" /> Document status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {docTotal === 0 ? (
              <p className="text-muted-foreground text-sm">No documents yet.</p>
            ) : (
              <BarChart
                data={DOC_STATUSES.map((s) => ({
                  label: s.label,
                  value: stats.document_stats[s.key] ?? 0,
                }))}
                barClassName="bg-viz-1"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daily token usage */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Token usage (last 14 days)</CardTitle>
        </CardHeader>
        <CardContent>
          <ColumnChart
            data={columnsFromSeries(stats.daily_usage_14d, ["tokens"])}
            series={[{ key: "tokens", label: "Tokens", color: "var(--viz-1)" }]}
            emptyLabel="No AI usage in the last 14 days."
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top models */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top models (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_models_30d.length === 0 ? (
              <p className="text-muted-foreground text-sm">No model data recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Runs</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.top_models_30d.map((m) => (
                    <TableRow key={m.model}>
                      <TableCell className="font-mono text-xs">{m.model}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(m.runs)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(m.tokens)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Top chatbots (port extra, kept) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top chatbots by usage</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_chatbots.length === 0 ? (
              <p className="text-muted-foreground text-sm">No chatbot activity recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chatbot</TableHead>
                    <TableHead>Workspace</TableHead>
                    <TableHead className="text-right">Runs</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.top_chatbots.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {c.workspace_id ? `#${c.workspace_id}` : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(c.runs)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(c.tokens)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
