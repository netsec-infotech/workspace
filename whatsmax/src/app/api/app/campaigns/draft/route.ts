import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { campaignDraftSchema } from "@/modules/broadcasting/schemas"
import { upsertDraft } from "@/modules/broadcasting/services/campaign-service"

/** POST /api/app/campaigns/draft — wizard autosave; upserts a draft campaign. */
export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, campaignDraftSchema)
  const result = await upsertDraft(workspaceId, user.id, {
    ...data,
    audience_type: data.audience_type ?? "segment",
  })
  return ok(result)
})
