import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { aiPlanSchema } from "@/modules/social/schemas"
import { aiPlanCalendar, toAiHttpError } from "@/modules/social/services/ai"

/** AI planner — generate a content-calendar plan (SocialPostController@aiPlan). */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, aiPlanSchema)
  const result = await aiPlanCalendar(workspaceId, {
    topic: data.topic,
    campaign_goal: data.campaign_goal,
    tone: data.tone,
    post_count: data.post_count,
    start_date: data.start_date,
    end_date: data.end_date,
    target_accounts: data.target_accounts,
    timezone: data.timezone,
  }).catch((err: unknown) => {
    throw toAiHttpError(err)
  })
  return ok(result)
})
