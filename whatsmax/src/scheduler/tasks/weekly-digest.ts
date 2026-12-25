import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { sendTemplatedMail } from "@/lib/mail-templates"
import type { ScheduledTask } from "./index"

/**
 * Weekly performance digest for workspace owners — the port of
 * `reports:weekly-digest` (Mondays 09:00).
 *
 * Opt-out lives in the `weekly_digest_enabled` ClientSetting (default: on).
 * Workspaces are walked in pages so a large install never loads them all.
 */

const PAGE = 50

interface DigestStats {
  messages_sent: number
  delivery_rate: number
  conversations_opened: number
  conversations_resolved: number
  ai_runs: number
  ai_tokens: number
  ai_cost_usd: number
  top_campaign: { name: string; delivered_pct: number } | null
  top_chatbot: { name: string; runs: number } | null
}

async function buildStats(workspaceId: number, from: Date, to: Date): Promise<DigestStats> {
  const window = { gte: from, lt: to }

  const [messagesSent, totalRecipients, delivered, convsOpened, convsResolved] =
    await Promise.all([
      prisma.message.count({
        where: {
          direction: "out",
          created_at: window,
          conversation: { workspace_id: workspaceId },
        },
      }),
      prisma.campaignRecipient.count({
        where: { created_at: window, campaign: { workspace_id: workspaceId } },
      }),
      prisma.campaignRecipient.count({
        where: {
          created_at: window,
          status: { in: ["delivered", "read"] },
          campaign: { workspace_id: workspaceId },
        },
      }),
      prisma.conversation.count({ where: { workspace_id: workspaceId, created_at: window } }),
      prisma.conversation.count({
        where: { workspace_id: workspaceId, status: "resolved", updated_at: window },
      }),
    ])

  const deliveryRate =
    totalRecipients > 0 ? Math.round((delivered / totalRecipients) * 1000) / 10 : 0

  // AiRun has no workspace column; it hangs off the chatbot, so scope by the
  // workspace's chatbot ids.
  const chatbots = await prisma.aiChatbot.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true, name: true },
  })
  const chatbotIds = chatbots.map((c) => c.id)

  let aiRuns = 0
  let aiTokens = 0
  let aiCostCents = 0
  let topChatbot: { name: string; runs: number } | null = null

  if (chatbotIds.length > 0) {
    const totals = await prisma.aiRun.aggregate({
      where: { chatbot_id: { in: chatbotIds }, created_at: window },
      _count: { _all: true },
      _sum: { prompt_tokens: true, completion_tokens: true, cost_cents: true },
    })
    aiRuns = totals._count._all
    aiTokens = (totals._sum.prompt_tokens ?? 0) + (totals._sum.completion_tokens ?? 0)
    aiCostCents = totals._sum.cost_cents ?? 0

    const byBot = await prisma.aiRun.groupBy({
      by: ["chatbot_id"],
      where: { chatbot_id: { in: chatbotIds }, created_at: window },
      _count: { _all: true },
      orderBy: { _count: { chatbot_id: "desc" } },
      take: 1,
    })
    const top = byBot[0]
    if (top?.chatbot_id) {
      const name = chatbots.find((c) => c.id === top.chatbot_id)?.name
      if (name) topChatbot = { name, runs: top._count._all }
    }
  }

  // Top campaign by delivered count. Campaigns in the window are few, so
  // counting each one's recipients is cheaper than a hand-rolled join.
  const campaigns = await prisma.campaign.findMany({
    where: { workspace_id: workspaceId, created_at: window },
    select: { id: true, name: true },
  })

  let topCampaign: { name: string; delivered_pct: number } | null = null
  let bestDelivered = -1
  for (const campaign of campaigns) {
    const [total, ok] = await Promise.all([
      prisma.campaignRecipient.count({ where: { campaign_id: campaign.id } }),
      prisma.campaignRecipient.count({
        where: { campaign_id: campaign.id, status: { in: ["delivered", "read"] } },
      }),
    ])
    if (ok > bestDelivered) {
      bestDelivered = ok
      topCampaign = {
        name: campaign.name,
        delivered_pct: total > 0 ? Math.round((ok / total) * 1000) / 10 : 0,
      }
    }
  }

  return {
    messages_sent: messagesSent,
    delivery_rate: deliveryRate,
    conversations_opened: convsOpened,
    conversations_resolved: convsResolved,
    ai_runs: aiRuns,
    ai_tokens: aiTokens,
    ai_cost_usd: Math.round(aiCostCents) / 100,
    top_campaign: topCampaign,
    top_chatbot: topChatbot,
  }
}

/** "Aug 1–Aug 7, 2026" */
function periodLabel(from: Date, to: Date): string {
  const short = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const lastDay = new Date(to.getTime() - 86_400_000)
  const long = lastDay.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
  return `${short(from)}–${long}`
}

export const weeklyDigest: ScheduledTask = {
  name: "weekly-digest",
  cron: "0 9 * * 1",
  async run() {
    const to = new Date()
    to.setHours(0, 0, 0, 0)
    const from = new Date(to.getTime() - 7 * 86_400_000)
    const period = periodLabel(from, to)

    const appUrl = (env.appUrl || "").replace(/\/$/, "")
    const dashboardUrl = `${appUrl}/app`
    const settingsUrl = `${appUrl}/app/settings`

    let cursor = 0
    let sent = 0

    for (;;) {
      const workspaces = await prisma.workspace.findMany({
        where: { id: { gt: cursor } },
        orderBy: { id: "asc" },
        take: PAGE,
        include: { owner: true },
      })
      if (workspaces.length === 0) break
      cursor = workspaces[workspaces.length - 1].id

      for (const workspace of workspaces) {
        const owner = workspace.owner
        if (!owner?.email || !owner.client_id) continue

        try {
          // Opt-out toggle; no row means enabled.
          const setting = await prisma.clientSetting.findUnique({
            where: {
              client_id_key: { client_id: owner.client_id, key: "weekly_digest_enabled" },
            },
          })
          if (setting?.value === "0" || setting?.value === "false") continue

          const stats = await buildStats(workspace.id, from, to)

          const ok = await sendTemplatedMail("weekly_digest", owner.email, {
            user_name: owner.name,
            workspace_name: workspace.name,
            period,
            messages_sent: stats.messages_sent,
            delivery_rate: stats.delivery_rate,
            conversations_opened: stats.conversations_opened,
            conversations_resolved: stats.conversations_resolved,
            ai_runs: stats.ai_runs,
            ai_tokens: stats.ai_tokens,
            ai_cost_usd: stats.ai_cost_usd.toFixed(2),
            top_campaign: stats.top_campaign
              ? `${stats.top_campaign.name} (${stats.top_campaign.delivered_pct}% delivered)`
              : "—",
            top_chatbot: stats.top_chatbot
              ? `${stats.top_chatbot.name} (${stats.top_chatbot.runs} runs)`
              : "—",
            dashboard_url: dashboardUrl,
            settings_url: settingsUrl,
          })
          if (ok) sent++
        } catch (e) {
          console.error(
            `[scheduler] weekly-digest workspace #${workspace.id} error:`,
            (e as Error).message
          )
        }
      }
    }

    console.info(`[scheduler] weekly-digest: sent ${sent} digest email(s) for ${period}`)
  },
}
