import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { dispatchWorkspaceRescore } from "@/modules/leads/services/rescore-dispatch"

/** Port of LeadPipelineController@rescore — queued, never inline. */
export const POST = handler(async () => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  // One rescore per workspace in flight (see dispatchWorkspaceRescore).
  await dispatchWorkspaceRescore(workspaceId)

  return ok({ message: "Rescoring your leads — the board will update shortly." })
})
