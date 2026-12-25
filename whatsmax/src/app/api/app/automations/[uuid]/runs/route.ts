import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { listRuns } from "@/modules/automation/services/automation-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const runs = await listRuns(workspaceId, uuid)
  return ok(runs)
})
