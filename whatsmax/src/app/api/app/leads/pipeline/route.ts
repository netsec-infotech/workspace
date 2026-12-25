import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { getBoard, leadDetail } from "@/modules/leads/services/pipeline-manager"
import { scoringSettingsFor, SCORING_RULES } from "@/modules/leads/services/lead-scorer"
import {
  CALL_OUTCOMES,
  MANUAL_ACTIVITY_TYPES,
} from "@/modules/leads/services/activity-recorder"
import { STAGE_COLORS } from "@/modules/leads/services/pipeline-manager"
import { maskLead, maskLeadActivity } from "@/modules/leads/services/lead-service"

const querySchema = z.object({
  band: z.enum(["hot", "warm", "cold"]).optional(),
  search: z.string().max(128).optional(),
  // Not z.coerce.boolean(): that turns "0" and "false" into true.
  due: z
    .enum(["1", "0", "true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "1" || v === "true")),
  lead: z.coerce.number().int().positive().optional(),
})

/** Board payload — port of LeadPipelineController@index. */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const filters = parseQuery(req, querySchema)

  const [board, scoring, detail] = await Promise.all([
    getBoard(workspaceId, filters),
    scoringSettingsFor(workspaceId),
    filters.lead ? leadDetail(workspaceId, filters.lead) : Promise.resolve(null),
  ])

  // Lead::demoMask / LeadActivity::demoMask — no-ops outside demo mode.
  const maskedBoard = {
    ...board,
    stages: board.stages.map((stage) => ({ ...stage, leads: stage.leads.map(maskLead) })),
  }
  const maskedDetail = detail
    ? {
        ...detail,
        lead: maskLead(detail.lead),
        activities: detail.activities.map(maskLeadActivity),
      }
    : null

  return ok({
    ...maskedBoard,
    colors: STAGE_COLORS,
    filters,
    scoring: { ...scoring, rules: SCORING_RULES },
    activityTypes: MANUAL_ACTIVITY_TYPES,
    callOutcomes: CALL_OUTCOMES,
    leadDetail: maskedDetail,
  })
})
