/**
 * Recomputes and persists a campaign's totals_json from its recipients —
 * port of Campaign::updateTotals().
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

export interface CampaignTotals {
  total: number
  queued: number
  sent: number
  delivered: number
  read: number
  failed: number
  /** Recipients with clicked_at set — status stays `read`, so counted separately. */
  clicked: number
  /** Recipients with opted_out_at set. */
  unsubscribed: number
}

const STATUS_KEYS = ["queued", "sent", "delivered", "read", "failed"] as const

export async function computeTotals(campaignId: number): Promise<CampaignTotals> {
  const [grouped, clicked, unsubscribed] = await Promise.all([
    prisma.campaignRecipient.groupBy({
      by: ["status"],
      where: { campaign_id: campaignId },
      _count: true,
    }),
    prisma.campaignRecipient.count({
      where: { campaign_id: campaignId, clicked_at: { not: null } },
    }),
    prisma.campaignRecipient.count({
      where: { campaign_id: campaignId, opted_out_at: { not: null } },
    }),
  ])
  const totals: CampaignTotals = {
    total: 0,
    queued: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    clicked,
    unsubscribed,
  }
  for (const g of grouped) {
    const key = STATUS_KEYS.find((k) => k === g.status)
    if (key) totals[key] = g._count
    totals.total += g._count
  }
  return totals
}

export async function updateCampaignTotals(campaignId: number): Promise<CampaignTotals> {
  const totals = await computeTotals(campaignId)
  await prisma.campaign.update({
    where: { id: campaignId },
    data: { totals_json: totals as unknown as Prisma.InputJsonValue },
  })
  return totals
}
