import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import {
  campaignFunnel,
  campaignDeliveryOverTime,
  campaignFailedReasons,
} from "../../../../_lib/analytics"
import { v1Handler, abortError, idParam } from "../../../../_lib/http"

type Ctx = { params: Promise<{ campaignId: string }> }

/** GET /api/v1/analytics/campaign/{campaignId}/funnel — funnel + delivery curve + failures. */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "analytics:read")
  const { campaignId } = await ctx.params

  // Campaign::findOrFail() → 404 for an unknown id; abort_if(…, 403) for a
  // campaign owned by another workspace (AnalyticsApiController@campaignFunnel).
  const campaign = await prisma.campaign.findUnique({
    where: { id: idParam(campaignId, "Campaign", "message") },
  })
  if (!campaign) throw abortError(404, "Campaign not found.")
  if (campaign.workspace_id !== workspaceId) {
    throw abortError(403, "Campaign not found in this workspace.")
  }

  const [funnel, delivery_over_time, failed_reasons] = await Promise.all([
    campaignFunnel(campaign.id),
    campaignDeliveryOverTime(campaign.id),
    campaignFailedReasons(campaign.id),
  ])
  return ok({ data: { funnel, delivery_over_time, failed_reasons } })
})
