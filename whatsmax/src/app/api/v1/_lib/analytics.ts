import { prisma } from "@/lib/db"
import { dateKey, fillDateSeries } from "./analytics-dates"

export { rangeParams } from "./analytics-dates"

/**
 * Analytics queries for the public /api/v1/analytics/* surface — port of
 * App\Services\AnalyticsService (the subset the API controller exposes).
 * Implemented with raw SQL (MySQL) because they aggregate with DATE()/JOIN
 * across relations, which Prisma's groupBy cannot express directly.
 */

type Row = Record<string, unknown>
const num = (v: unknown): number => (v == null ? 0 : Number(v))
const str = (v: unknown): string => (v == null ? "" : String(v))

export async function messageVolumeByChannel(wsId: number, from: Date, to: Date) {
  const rows = (await prisma.$queryRaw`
    SELECT DATE(messages.created_at) as date, messages.channel as channel, COUNT(*) as total
    FROM messages
    JOIN conversations ON conversations.id = messages.conversation_id
    WHERE conversations.workspace_id = ${wsId}
      AND messages.created_at BETWEEN ${from} AND ${to}
    GROUP BY date, messages.channel
    ORDER BY date
  `) as Row[]

  const byDate: Record<string, Record<string, number>> = {}
  const channels = new Set<string>()
  for (const r of rows) {
    const date = dateKey(r.date)
    const ch = str(r.channel)
    channels.add(ch)
    ;(byDate[date] ??= {})[ch] = num(r.total)
  }
  return fillDateSeries(from, to, byDate, [...channels])
}

export async function campaignFunnel(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT status, COUNT(*) as total FROM campaign_recipients
    WHERE campaign_id = ${campaignId} GROUP BY status
  `) as Row[]
  const counts: Record<string, number> = {}
  for (const r of rows) counts[str(r.status)] = num(r.total)
  const steps = ["queued", "sent", "delivered", "read", "failed"]
  return steps
    .map((s) => ({ name: s.charAt(0).toUpperCase() + s.slice(1), value: counts[s] ?? 0 }))
    .filter((i) => i.value > 0)
}

export async function campaignDeliveryOverTime(campaignId: number) {
  const q = (col: string) =>
    prisma.$queryRawUnsafe(
      `SELECT DATE_FORMAT(${col}, '%Y-%m-%d %H:00') as hour, COUNT(*) as total
       FROM campaign_recipients WHERE campaign_id = ? AND ${col} IS NOT NULL
       GROUP BY hour ORDER BY hour`,
      campaignId
    ) as Promise<Row[]>

  const [sent, delivered, read] = await Promise.all([q("sent_at"), q("delivered_at"), q("read_at")])
  const map = (rows: Row[]) => {
    const m: Record<string, number> = {}
    for (const r of rows) m[str(r.hour)] = num(r.total)
    return m
  }
  const s = map(sent)
  const d = map(delivered)
  const rd = map(read)
  const hours = [...new Set([...Object.keys(s), ...Object.keys(d), ...Object.keys(rd)])].sort()
  return hours.map((h) => ({ hour: h, sent: s[h] ?? 0, delivered: d[h] ?? 0, read: rd[h] ?? 0 }))
}

export async function campaignFailedReasons(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT COALESCE(failed_reason, 'unknown') as name, COUNT(*) as value
    FROM campaign_recipients WHERE campaign_id = ${campaignId} AND status = 'failed'
    GROUP BY name ORDER BY value DESC
  `) as Row[]
  return rows.map((r) => ({ name: str(r.name), value: num(r.value) }))
}

export async function aiKpis(wsId: number, from: Date, to: Date) {
  const rows = (await prisma.$queryRaw`
    SELECT COUNT(*) as total_runs,
           SUM(prompt_tokens + completion_tokens) as total_tokens,
           SUM(cost_cents) as total_cost_cents,
           AVG(latency_ms) as avg_latency_ms,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_runs
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${from} AND ${to}
  `) as Row[]
  const r = rows[0] ?? {}
  const totalRuns = num(r.total_runs)
  const failed = num(r.failed_runs)
  return {
    total_runs: totalRuns,
    total_tokens: num(r.total_tokens),
    total_cost_cents: num(r.total_cost_cents),
    avg_latency_ms: Math.round(num(r.avg_latency_ms)),
    error_rate: totalRuns > 0 ? Math.round((failed / totalRuns) * 1000) / 10 : 0,
  }
}

export async function aiUsageByDay(wsId: number, from: Date, to: Date) {
  const rows = (await prisma.$queryRaw`
    SELECT DATE(ai_runs.created_at) as date,
           SUM(prompt_tokens) as prompt,
           SUM(completion_tokens) as completion,
           SUM(cost_cents) as cost_cents
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${from} AND ${to}
    GROUP BY date ORDER BY date
  `) as Row[]
  const byDate: Record<string, Record<string, number>> = {}
  for (const r of rows) {
    byDate[dateKey(r.date)] = {
      prompt: num(r.prompt),
      completion: num(r.completion),
      cost_cents: num(r.cost_cents),
    }
  }
  return fillDateSeries(from, to, byDate, ["prompt", "completion", "cost_cents"])
}

export async function aiUsageByModel(wsId: number, from: Date, to: Date) {
  const rows = (await prisma.$queryRaw`
    SELECT ai_runs.model as model,
           SUM(prompt_tokens + completion_tokens) as tokens,
           SUM(cost_cents) as cost_cents
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${from} AND ${to}
    GROUP BY ai_runs.model ORDER BY tokens DESC
  `) as Row[]
  return rows.map((r) => ({
    name: r.model ? str(r.model) : "unknown",
    value: num(r.tokens),
    cost_cents: num(r.cost_cents),
  }))
}

export async function conversationsResolvedOverTime(wsId: number, from: Date, to: Date) {
  const opened = (await prisma.$queryRaw`
    SELECT DATE(created_at) as date, COUNT(*) as total FROM conversations
    WHERE workspace_id = ${wsId} AND created_at BETWEEN ${from} AND ${to}
    GROUP BY date ORDER BY date
  `) as Row[]
  const resolved = (await prisma.$queryRaw`
    SELECT DATE(updated_at) as date, COUNT(*) as total FROM conversations
    WHERE workspace_id = ${wsId} AND status = 'resolved' AND updated_at BETWEEN ${from} AND ${to}
    GROUP BY date ORDER BY date
  `) as Row[]
  const byDate: Record<string, Record<string, number>> = {}
  for (const r of opened) (byDate[dateKey(r.date)] ??= {}).opened = num(r.total)
  for (const r of resolved) (byDate[dateKey(r.date)] ??= {}).resolved = num(r.total)
  return fillDateSeries(from, to, byDate, ["opened", "resolved"])
}

export async function conversationChannelMix(wsId: number, from: Date, to: Date) {
  const rows = (await prisma.$queryRaw`
    SELECT messages.channel as name, COUNT(DISTINCT conversations.id) as value
    FROM messages
    JOIN conversations ON conversations.id = messages.conversation_id
    WHERE conversations.workspace_id = ${wsId}
      AND messages.created_at BETWEEN ${from} AND ${to}
    GROUP BY messages.channel ORDER BY value DESC
  `) as Row[]
  return rows.map((r) => ({ name: str(r.name), value: num(r.value) }))
}
