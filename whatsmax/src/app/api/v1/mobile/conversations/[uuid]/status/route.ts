import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { updateConversationStatus } from "@/modules/inbox/services/inbox-service"
import { mobileStatusSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** PATCH /api/v1/mobile/conversations/{uuid}/status — open/pending/resolved/snoozed. */
export const PATCH = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const data = await parseInput(req, mobileStatusSchema)

  await updateConversationStatus(workspaceId, uuid, data.status, user.id)
  return ok({ ok: true, status: data.status })
})
