import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { emailAiImproveSubjectSchema } from "@/modules/broadcasting/schemas"
import { improveSubject } from "@/modules/broadcasting/services/email-ai"

/** POST /api/app/campaigns/improve-subject — EmailAiController::improveSubject → { suggestions[3] }. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, emailAiImproveSubjectSchema)
  return ok(await improveSubject(workspaceId, data))
})
