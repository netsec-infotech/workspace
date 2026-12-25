import { z } from "zod"
import { handler, parseBody, created, notFound, numericParam, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import {
  CALL_OUTCOMES,
  MANUAL_ACTIVITY_TYPES,
  recordActivity,
} from "@/modules/leads/services/activity-recorder"
import { moveLead } from "@/modules/leads/services/pipeline-manager"

type Ctx = { params: Promise<{ lead: string }> }

const activitySchema = z.object({
  type: z.enum(MANUAL_ACTIVITY_TYPES),
  body: z.string().max(2000).optional().nullable(),
  outcome: z.enum(CALL_OUTCOMES).optional().nullable(),
  next_follow_up_at: z.coerce.date().optional().nullable(),
  clear_follow_up: z.coerce.boolean().optional(),
  stage_id: z.coerce.number().int().positive().optional().nullable(),
})

/**
 * Log a follow-up — port of LeadPipelineController@storeActivity.
 *
 * The stage change rides along in the same request because the call IS the
 * reason the lead moved; two round trips would let one half land without the
 * other.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { lead: leadParam } = await ctx.params
  const data = await parseBody(req, activitySchema)

  const lead = await prisma.lead.findFirst({
    where: { id: numericParam(leadParam, "Lead"), workspace_id: workspaceId },
  })
  if (!lead) throw notFound("Lead not found.")

  // A note with no words and no outcome records nothing.
  if (data.type === "note" && !data.body?.trim()) {
    throw new HttpError(422, "Validation failed.", {
      errors: { body: ["Add a note before saving."] },
    })
  }

  const activity = await recordActivity(
    lead,
    data.type,
    data.body ?? null,
    data.outcome ? { outcome: data.outcome } : {},
    user.id
  )

  if (data.clear_follow_up) {
    await prisma.lead.update({ where: { id: lead.id }, data: { next_follow_up_at: null } })
  } else if (data.next_follow_up_at) {
    await prisma.lead.update({
      where: { id: lead.id },
      data: { next_follow_up_at: data.next_follow_up_at },
    })
  }

  if (data.stage_id && data.stage_id !== lead.stage_id) {
    const stage = await prisma.leadPipelineStage.findFirst({
      where: { id: data.stage_id, workspace_id: workspaceId },
    })
    if (!stage) throw notFound("Stage not found.")
    await moveLead(lead, stage, 0)
  }

  return created(activity)
})
