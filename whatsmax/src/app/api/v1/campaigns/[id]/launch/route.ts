import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { enforceLimit, trackUsage } from "@/lib/usage"
import { launchCampaign } from "@/modules/broadcasting/services/campaign-service"
import { iso } from "../../../_lib/resources"
import { campaignLaunchSchema } from "../../../_lib/schemas"
import { v1Handler, parseInput, apiError, idParam } from "../../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/v1/campaigns/{id}/launch — queue a draft/paused campaign. */
export const POST = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "campaigns:write")
  guardDemo()
  const { id } = await ctx.params

  const campaign = await prisma.campaign.findFirst({
    where: { id: idParam(id, "Campaign"), workspace_id: workspaceId },
  })
  if (!campaign) throw apiError(404, "Campaign not found.")
  if (!["draft", "paused"].includes(campaign.status)) {
    throw apiError(422, `Campaign cannot be launched from status: ${campaign.status}.`)
  }

  // Plan enforcement (mirrors `limit:campaigns_per_month,campaigns`).
  await enforceLimit(workspaceId, "campaigns_per_month", "campaigns")

  const data = await parseInput(req, campaignLaunchSchema)
  let scheduleAt: Date | null = campaign.schedule_at
  if (data.schedule_at !== undefined) {
    scheduleAt = data.schedule_at ? new Date(data.schedule_at) : null
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: "queued", schedule_at: scheduleAt },
  })

  // Immediate launch when there is no future schedule (LaunchCampaignJob equivalent).
  if (!scheduleAt || scheduleAt.getTime() <= Date.now()) {
    await launchCampaign(workspaceId, campaign.uuid)
  }

  await trackUsage(workspaceId, "campaigns")

  return ok({ ok: true, status: "queued", schedule_at: iso(scheduleAt) })
})
