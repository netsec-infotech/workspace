import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { serializeCampaignRecipient } from "../../../_lib/resources"
import { pageParam, requestPath, resourceCollection } from "../../../_lib/pagination"
import { v1Handler, apiError, idParam } from "../../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/v1/campaigns/{id}/recipients — paginated recipient rows (50/page). */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "campaigns:read")
  const { id } = await ctx.params

  const campaign = await prisma.campaign.findFirst({
    where: { id: idParam(id, "Campaign"), workspace_id: workspaceId },
  })
  if (!campaign) throw apiError(404, "Campaign not found.")

  const perPage = 50
  const page = pageParam(req)
  const where = { campaign_id: campaign.id }

  const [total, rows] = await Promise.all([
    prisma.campaignRecipient.count({ where }),
    prisma.campaignRecipient.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok(
    resourceCollection(rows.map(serializeCampaignRecipient), { page, perPage, total, path: requestPath(req) })
  )
})
