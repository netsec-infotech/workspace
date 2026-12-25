import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { testSendSchema } from "@/modules/broadcasting/schemas"
import { testSendCampaign } from "@/modules/broadcasting/services/campaign-service"

type Ctx = { params: Promise<{ uuid: string }> }

/** POST /api/app/campaigns/{uuid}/test-send — send this campaign to one target. */
export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const data = await parseBody(req, testSendSchema)
  const result = await testSendCampaign(
    workspaceId,
    uuid,
    { phone_e164: data.phone_e164 ?? null, email: data.email ?? null },
    { name: user.name }
  )
  return ok(result)
})
