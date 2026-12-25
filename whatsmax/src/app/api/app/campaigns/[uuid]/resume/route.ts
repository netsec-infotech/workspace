import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { resumeCampaign } from "@/modules/broadcasting/services/campaign-service"

type Ctx = { params: Promise<{ uuid: string }> }

/** POST /api/app/campaigns/{uuid}/resume — resume a paused campaign. */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const result = await resumeCampaign(workspaceId, uuid)
  return ok(result)
})
