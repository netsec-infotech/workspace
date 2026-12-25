import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { audiencePreviewSchema } from "@/modules/broadcasting/schemas"
import { audiencePreview } from "@/modules/broadcasting/services/audience"

/**
 * POST /api/app/campaigns/audience-preview — matched / deliverable counts +
 * a small sample for the wizard's reach estimate.
 */
export const POST = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, audiencePreviewSchema)
  const result = await audiencePreview(
    workspaceId,
    data.channel,
    data.audience_type,
    data.audience_ref ?? null
  )
  return ok(result)
})
