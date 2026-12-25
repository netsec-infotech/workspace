import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { automationCreateSchema } from "@/modules/automation/schemas"
import { listAutomations, createAutomation } from "@/modules/automation/services/automation-service"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const automations = await listAutomations(workspaceId)
  return ok(automations)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, automationCreateSchema)
  const automation = await createAutomation(workspaceId, data)
  return created({ uuid: automation.uuid })
})
