import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { serializeCampaign } from "../../_lib/resources"
import { campaignUpdateSchema } from "../../_lib/schemas"
import { v1Handler, parseInput, apiError, idParam } from "../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** Recompute campaign totals fresh from recipient rows (port of Campaign::updateTotals). */
async function recomputeTotals(campaignId: number) {
  const grouped = await prisma.campaignRecipient.groupBy({
    by: ["status"],
    where: { campaign_id: campaignId },
    _count: true,
  })
  const totals = { total: 0, queued: 0, sent: 0, delivered: 0, read: 0, failed: 0 }
  for (const g of grouped) {
    const n = typeof g._count === "number" ? g._count : 0
    if (g.status in totals) totals[g.status as keyof typeof totals] = n
    totals.total += n
  }
  return totals
}

/** GET /api/v1/campaigns/{id} — with fresh stats. */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "campaigns:read")
  const { id } = await ctx.params
  const campaign = await prisma.campaign.findFirst({
    where: { id: idParam(id, "Campaign"), workspace_id: workspaceId },
  })
  if (!campaign) throw apiError(404, "Campaign not found.")

  const totals = await recomputeTotals(campaign.id)
  const updated = await prisma.campaign.update({
    where: { id: campaign.id },
    data: { totals_json: totals as unknown as Prisma.InputJsonValue },
  })
  return ok({ data: serializeCampaign(updated) })
})

/** PATCH /api/v1/campaigns/{id} — update a draft or paused campaign. */
export const PATCH = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "campaigns:write")
  guardDemo()
  const { id } = await ctx.params
  const campaign = await prisma.campaign.findFirst({
    where: { id: idParam(id, "Campaign"), workspace_id: workspaceId },
  })
  if (!campaign) throw apiError(404, "Campaign not found.")
  if (!["draft", "paused"].includes(campaign.status)) {
    throw apiError(422, "Only draft or paused campaigns can be edited.")
  }

  const data = await parseInput(req, campaignUpdateSchema)
  const patch: Prisma.CampaignUpdateInput = {}
  if (data.name !== undefined) patch.name = data.name
  if (data.channel !== undefined) patch.channel = data.channel as never
  if (data.audience_type !== undefined) patch.audience_type = data.audience_type as never
  if (data.audience_ref !== undefined) patch.audience_ref = data.audience_ref
  if (data.template_ref !== undefined) patch.template_ref = (data.template_ref ?? undefined) as Prisma.InputJsonValue
  if (data.payload_json !== undefined) patch.payload_json = (data.payload_json ?? undefined) as Prisma.InputJsonValue
  if (data.schedule_at !== undefined) patch.schedule_at = data.schedule_at ? new Date(data.schedule_at) : null
  if (data.timezone !== undefined) patch.timezone = data.timezone

  const updated = await prisma.campaign.update({ where: { id: campaign.id }, data: patch })
  return ok({ data: serializeCampaign(updated) })
})
