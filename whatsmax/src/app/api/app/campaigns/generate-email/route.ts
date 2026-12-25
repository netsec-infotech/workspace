import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { emailAiGenerateSchema } from "@/modules/broadcasting/schemas"
import { generateEmail } from "@/modules/broadcasting/services/email-ai"

/** POST /api/app/campaigns/generate-email — EmailAiController::generate → { subject, body }. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, emailAiGenerateSchema)
  return ok(await generateEmail(workspaceId, data))
})
