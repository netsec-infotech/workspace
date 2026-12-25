import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { handoverConversation } from "@/modules/inbox/services/inbox-service"
import { mobileHandoverSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** POST /api/v1/mobile/conversations/{uuid}/handover — switch between human/bot. */
export const POST = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const data = await parseInput(req, mobileHandoverSchema)

  const mode = data.mode ?? "human"
  await handoverConversation(workspaceId, uuid, mode, user.id)
  return ok({ ok: true, assigned_to: mode })
})
