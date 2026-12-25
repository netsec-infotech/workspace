import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { v1Handler, apiError, idParam } from "../../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/v1/campaigns/{id}/pause — pause a sending campaign. */
export const POST = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "campaigns:write")
  guardDemo()
  const { id } = await ctx.params

  const campaign = await prisma.campaign.findFirst({
    where: { id: idParam(id, "Campaign"), workspace_id: workspaceId },
  })
  if (!campaign) throw apiError(404, "Campaign not found.")
  if (campaign.status !== "sending") {
    throw apiError(422, 'Only campaigns with status "sending" can be paused.')
  }

  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "paused" } })
  return ok({ ok: true, status: "paused" })
})
