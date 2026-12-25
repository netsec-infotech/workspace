import { handler, parseBody, parseQuery, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { campaignListQuerySchema, campaignSchema } from "@/modules/broadcasting/schemas"
import { createCampaign, listCampaigns } from "@/modules/broadcasting/services/campaign-service"

/**
 * GET /api/app/campaigns?channel=&status=&page= — CampaignController::index
 * (filters, latest first, 25 per page). Returns `{ data, meta }`.
 */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const filters = parseQuery(req, campaignListQuerySchema)
  return ok(await listCampaigns(workspaceId, filters))
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, campaignSchema)
  const campaign = await createCampaign(workspaceId, user.id, data)
  return created({ uuid: campaign.uuid })
})
