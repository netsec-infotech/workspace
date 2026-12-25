import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { automationTestSchema } from "@/modules/automation/schemas"
import { getAutomation } from "@/modules/automation/services/automation-service"
import { testRun } from "@/modules/automation/services/engine"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/app/automations/{uuid}/test — dry-run the builder graph and return a
 * step-by-step trace. Conditions evaluate for real (read-only); every
 * side-effecting node is only previewed — no messages sent, no records written,
 * no external APIs called, no AI tokens spent. Ports AutomationController@test.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  const automation = await getAutomation(workspaceId, uuid)
  const data = await parseBody(req, automationTestSchema)

  // Prefer the (possibly unsaved) builder state from the request; fall back to
  // the persisted graph so the Test button works before saving.
  const nodes = data.nodes ?? automation.nodes
  const edges = data.edges ?? automation.edges

  // Honour an unsaved trigger selection — in-memory only, never persisted.
  if (data.trigger_type !== undefined) automation.trigger_type = data.trigger_type

  const context: Record<string, unknown> = { ...(data.context ?? {}) }
  if (data.sample_message) context.message_body = data.sample_message

  const result = await testRun(automation, nodes, edges, context)
  return ok(result)
})
