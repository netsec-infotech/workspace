import { handler, parseBody, ok, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { campaignSchema } from "@/modules/broadcasting/schemas"
import {
  deleteCampaign,
  getCampaignWithStats,
  recentRecipients,
  updateCampaign,
} from "@/modules/broadcasting/services/campaign-service"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * GET — CampaignController::show payload: the campaign (totals refreshed while
 * it is still moving), grouped recipient stats and the 10 most recent recipients.
 * Polled by the Show page while the campaign is queued/sending.
 */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const result = await getCampaignWithStats(workspaceId, uuid)
  if (!result) throw notFound("Campaign not found.")
  const sample = await recentRecipients(result.campaign.id)
  return ok({ ...result, sample })
})

export const PATCH = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const data = await parseBody(req, campaignSchema)
  const result = await updateCampaign(workspaceId, uuid, data)
  return ok(result)
})

/** DELETE — drafts only (422 otherwise), mirrors CampaignController::destroy. */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  await deleteCampaign(workspaceId, uuid)
  return noContent()
})
