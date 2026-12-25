import { handler, parseBody, ok, noContent } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { automationUpdateSchema } from "@/modules/automation/schemas"
import {
  getAutomation,
  updateAutomation,
  deleteAutomation,
} from "@/modules/automation/services/automation-service"

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const automation = await getAutomation(workspaceId, uuid)
  return ok(automation)
})

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const input = await parseBody(req, automationUpdateSchema)
  const automation = await updateAutomation(workspaceId, uuid, input)
  return ok(automation)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  await deleteAutomation(workspaceId, uuid)
  return noContent()
})
