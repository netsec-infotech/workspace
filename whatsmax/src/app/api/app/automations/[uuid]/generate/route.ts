import { handler, parseBody, ok, fail, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { automationGenerateSchema } from "@/modules/automation/schemas"
import { getAutomation, updateAutomation } from "@/modules/automation/services/automation-service"
import { generateWorkflow } from "@/modules/automation/services/workflow-generator"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/app/automations/{uuid}/generate — turn a natural-language prompt
 * into a full automation graph via the workspace LLM and return it. Ports
 * AutomationController@generate:
 *
 *   persist: false (default) — the builder's "Generate with AI": the graph is only
 *     returned so the canvas can show it for review. NOTHING is saved until the
 *     user hits Save, so an active automation is never overwritten by a draft.
 *   persist: true — the index page's create-from-prompt flow: the graph is written
 *     onto the freshly created draft before the builder opens.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  await getAutomation(workspaceId, uuid) // scope check (404 if not in workspace)
  const { prompt, persist } = await parseBody(req, automationGenerateSchema)

  let workflow
  try {
    workflow = await generateWorkflow(workspaceId, prompt)
  } catch (e) {
    if (e instanceof HttpError) throw e
    // Laravel: { ok: false, error } with 422 — a provider/parse failure is the
    // caller's cue to rephrase, not a server error.
    return fail((e as Error).message || "Could not generate a workflow. Try rephrasing.", 422)
  }

  if (persist) {
    await updateAutomation(workspaceId, uuid, {
      name: workflow.name,
      trigger_type: workflow.trigger_type,
      trigger_config: workflow.trigger_config,
      nodes: workflow.nodes,
      edges: workflow.edges,
    })
  }

  return ok({ ...workflow, persisted: Boolean(persist) })
})
