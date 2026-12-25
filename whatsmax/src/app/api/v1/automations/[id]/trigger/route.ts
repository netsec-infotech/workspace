import { prisma } from "@/lib/db"
import { handler, parseBody, created, fail, notFound, numericParam } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { triggerForContact } from "@/modules/automation/services/engine"
import { automationTriggerSchema } from "../../../_lib/schemas"

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/v1/automations/{id}/trigger — fire an automation for a contact. */
export const POST = handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "automations:write")
  guardDemo()
  const { id } = await ctx.params

  const automation = await prisma.automation.findFirst({
    where: { id: numericParam(id, "Automation"), workspace_id: workspaceId },
  })
  if (!automation) throw notFound("Automation not found.")

  const data = await parseBody(req, automationTriggerSchema)
  const contact = await prisma.contact.findFirst({
    where: { id: data.contact_id, workspace_id: workspaceId, deleted_at: null },
  })
  if (!contact) throw notFound("Contact not found.")

  // The engine owns run creation (AutomationApiController@trigger): it refuses
  // draft/paused automations and a second run while one is in flight for the
  // same contact.
  const runId = await triggerForContact(automation, contact.id, { source: "api" })
  if (!runId) {
    return fail("Automation is not active, or a run for this contact is already in progress.", 422)
  }

  return created({
    run_id: runId,
    automation_id: automation.id,
    contact_id: contact.id,
    status: "pending",
  })
})
