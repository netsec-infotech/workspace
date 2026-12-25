import { handler, ok, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit, trackUsage } from "@/lib/usage"
import { launchSchema } from "@/modules/broadcasting/schemas"
import { launchCampaign } from "@/modules/broadcasting/services/campaign-service"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/app/campaigns/{uuid}/launch — mirrors CampaignController::launch
 * behind the `limit:campaigns_per_month,campaigns` middleware.
 *
 * Response: `{ uuid, status: "queued", scheduled, schedule_at }` — `scheduled`
 * is true when the campaign waits for the launch-scheduled-campaigns task.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  // Body is optional. `schedule_at` may be explicitly present as "" / null,
  // which means "send now"; absent keeps the campaign's own schedule.
  let raw: unknown = {}
  try {
    const text = await req.text()
    raw = text.trim() === "" ? {} : JSON.parse(text)
  } catch {
    throw new HttpError(422, "Invalid JSON body.")
  }
  const parsed = launchSchema.safeParse(raw ?? {})
  if (!parsed.success) {
    throw new HttpError(422, "The schedule at field must be a valid date.", {
      errors: { schedule_at: ["The schedule at field must be a valid date."] },
    })
  }
  const hasScheduleAt =
    !!raw && typeof raw === "object" && Object.prototype.hasOwnProperty.call(raw, "schedule_at")

  // Plan enforcement runs before anything is mutated (route middleware in Laravel).
  await enforceLimit(workspaceId, "campaigns_per_month", "campaigns")

  const result = await launchCampaign(workspaceId, uuid, {
    hasScheduleAt,
    schedule_at: parsed.data.schedule_at || null,
  })
  await trackUsage(workspaceId, "campaigns")
  return ok(result)
})
