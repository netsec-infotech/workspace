import { prisma } from "@/lib/db"
import { qdrantStatus } from "./vector-store"

/**
 * Global AI usage aggregated across all workspaces — port of
 * app/Http/Controllers/Admin/AiDashboardController.php. Shared by the admin
 * page (RSC) and GET /api/admin/ai.
 */

export interface AiDashboardStats {
  total_runs: number
  total_tokens: number
  cost_cents: number
  avg_latency_ms: number
  by_status: { status: string; count: number }[]
  top_chatbots: { id: number; name: string; workspace_id: number; runs: number; tokens: number }[]
  /** All-time top models (legacy shape, kept for API consumers). */
  top_models: { model: string; runs: number }[]
  /** AiDashboardController `topModels`: last 30 days, with tokens. */
  top_models_30d: { model: string; runs: number; tokens: number }[]
  /** AiDashboardController `dailyUsage`: last 14 days, zero-filled, ascending. */
  daily_usage_14d: { date: string; tokens: number; runs: number }[]
  /** AiDashboardController `qdrant`: vector-store status. */
  qdrant: { configured: boolean; healthy: boolean; url: string | null }
  // --- AiDashboardController.php shapes ---
  /** Enabled AiProviderConfig count per provider across all workspaces. */
  provider_stats: Record<string, number>
  /** Workspaces with at least one enabled AI provider. */
  configured_workspaces: number
  /** Rolled-up AiRun usage over the last 30 days. */
  usage_30d: {
    total_tokens: number
    total_runs: number
    error_runs: number
    avg_latency_ms: number
  }
  /** Daily AiRun timeseries over the last 30 days (ascending by date). */
  daily_usage: { date: string; tokens: number; runs: number }[]
  kb_count: number
  /** AiKbDocument count per status. */
  document_stats: Record<string, number>
  chatbot_count: number
  active_chatbot_count: number
}

/** Global AI usage aggregated across all workspaces. */
export async function collectAiStats(): Promise<AiDashboardStats> {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const [
    totals,
    statusGroups,
    chatbotGroups,
    modelGroups,
    providerGroups,
    workspaceGroups,
    usage30,
    errorRuns30,
    runs30,
    kbCount,
    documentGroups,
    chatbotCount,
    activeChatbotCount,
    models30,
    qdrant,
  ] = await Promise.all([
    prisma.aiRun.aggregate({
      _count: { _all: true },
      _sum: { prompt_tokens: true, completion_tokens: true, cost_cents: true },
      _avg: { latency_ms: true },
    }),
    prisma.aiRun.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.aiRun.groupBy({
      by: ["chatbot_id"],
      _count: { _all: true },
      _sum: { prompt_tokens: true, completion_tokens: true },
      orderBy: { _count: { chatbot_id: "desc" } },
      take: 5,
      where: { chatbot_id: { not: null } },
    }),
    prisma.aiRun.groupBy({
      by: ["model"],
      _count: { _all: true },
      orderBy: { _count: { model: "desc" } },
      take: 5,
      where: { model: { not: null } },
    }),
    // Provider distribution (enabled configs) across all workspaces.
    prisma.aiProviderConfig.groupBy({
      by: ["provider"],
      where: { enabled: true },
      _count: { _all: true },
    }),
    // Distinct workspaces with at least one enabled provider.
    prisma.aiProviderConfig.groupBy({
      by: ["workspace_id"],
      where: { enabled: true },
    }),
    prisma.aiRun.aggregate({
      where: { created_at: { gte: since30d } },
      _count: { _all: true },
      _sum: { prompt_tokens: true, completion_tokens: true },
      _avg: { latency_ms: true },
    }),
    prisma.aiRun.count({
      where: { created_at: { gte: since30d }, status: "error" },
    }),
    // Raw rows for the daily timeseries (bucketed by UTC date below).
    prisma.aiRun.findMany({
      where: { created_at: { gte: since30d } },
      select: { created_at: true, prompt_tokens: true, completion_tokens: true },
    }),
    prisma.aiKnowledgeBase.count(),
    prisma.aiKbDocument.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.aiChatbot.count(),
    prisma.aiChatbot.count({ where: { enabled: true } }),
    // Top models used over the last 30 days, with tokens.
    prisma.aiRun.groupBy({
      by: ["model"],
      where: { created_at: { gte: since30d }, model: { not: null } },
      _count: { _all: true },
      _sum: { prompt_tokens: true, completion_tokens: true },
      orderBy: { _count: { model: "desc" } },
      take: 5,
    }),
    qdrantStatus(),
  ])

  // Daily token/run timeseries (last 30 days, ascending).
  const dailyMap = new Map<string, { tokens: number; runs: number }>()
  for (const run of runs30) {
    const date = run.created_at.toISOString().slice(0, 10)
    const bucket = dailyMap.get(date) ?? { tokens: 0, runs: 0 }
    bucket.tokens += run.prompt_tokens + run.completion_tokens
    bucket.runs += 1
    dailyMap.set(date, bucket)
  }
  const dailyUsage = [...dailyMap.entries()]
    .map(([date, v]) => ({ date, tokens: v.tokens, runs: v.runs }))
    .sort((a, b) => a.date.localeCompare(b.date))

  // Last 14 days, zero-filled so the chart always has a continuous axis.
  const dailyUsage14: { date: string; tokens: number; runs: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const bucket = dailyMap.get(date)
    dailyUsage14.push({ date, tokens: bucket?.tokens ?? 0, runs: bucket?.runs ?? 0 })
  }

  // Resolve chatbot names for the top list.
  const chatbotIds = chatbotGroups
    .map((g) => g.chatbot_id)
    .filter((id): id is number => id != null)
  const chatbots = chatbotIds.length
    ? await prisma.aiChatbot.findMany({
        where: { id: { in: chatbotIds } },
        select: { id: true, name: true, workspace_id: true },
      })
    : []
  const cbMap = new Map(chatbots.map((c) => [c.id, c]))

  const promptSum = totals._sum.prompt_tokens ?? 0
  const completionSum = totals._sum.completion_tokens ?? 0

  return {
    total_runs: totals._count._all,
    total_tokens: promptSum + completionSum,
    cost_cents: totals._sum.cost_cents ?? 0,
    avg_latency_ms: Math.round(totals._avg.latency_ms ?? 0),
    by_status: statusGroups
      .map((g) => ({ status: g.status, count: g._count._all }))
      .sort((a, b) => b.count - a.count),
    top_chatbots: chatbotGroups.map((g) => {
      const cb = g.chatbot_id != null ? cbMap.get(g.chatbot_id) : undefined
      return {
        id: g.chatbot_id ?? 0,
        name: cb?.name ?? `Chatbot #${g.chatbot_id}`,
        workspace_id: cb?.workspace_id ?? 0,
        runs: g._count._all,
        tokens: (g._sum.prompt_tokens ?? 0) + (g._sum.completion_tokens ?? 0),
      }
    }),
    top_models: modelGroups
      .filter((g): g is typeof g & { model: string } => g.model != null)
      .map((g) => ({ model: g.model, runs: g._count._all })),
    top_models_30d: models30
      .filter((g): g is typeof g & { model: string } => g.model != null)
      .map((g) => ({
        model: g.model,
        runs: g._count._all,
        tokens: (g._sum.prompt_tokens ?? 0) + (g._sum.completion_tokens ?? 0),
      })),
    daily_usage_14d: dailyUsage14,
    qdrant,
    provider_stats: Object.fromEntries(
      providerGroups.map((g) => [g.provider, g._count._all])
    ),
    configured_workspaces: workspaceGroups.length,
    usage_30d: {
      total_tokens:
        (usage30._sum.prompt_tokens ?? 0) + (usage30._sum.completion_tokens ?? 0),
      total_runs: usage30._count._all,
      error_runs: errorRuns30,
      avg_latency_ms: Math.round(usage30._avg.latency_ms ?? 0),
    },
    daily_usage: dailyUsage,
    kb_count: kbCount,
    document_stats: Object.fromEntries(
      documentGroups.map((g) => [g.status, g._count._all])
    ),
    chatbot_count: chatbotCount,
    active_chatbot_count: activeChatbotCount,
  }
}
