import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { assignConversation } from "@/modules/inbox/services/inbox-service"
import { mobileAssignSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** PATCH /api/v1/mobile/conversations/{uuid}/assign — assign to an agent (or unassign). */
export const PATCH = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const data = await parseInput(req, mobileAssignSchema)

  const assigneeId = data.user_id ?? null
  if (assigneeId) {
    const member = await prisma.user.findFirst({ where: { id: assigneeId, workspace_id: workspaceId } })
    // User::where(workspace_id)->find() → abort_unless(…, 422): framework `message` key.
    if (!member) throw abortError(422, "User not found in workspace.")
  }

  await assignConversation(workspaceId, uuid, assigneeId, user.id)
  return ok({ ok: true, assigned_user_id: assigneeId })
})
