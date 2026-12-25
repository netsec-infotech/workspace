import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { isDemo, maskName, maskPhone, maskEmail, maskText } from "@/lib/demo"
import {
  getBoard,
  leadDetail as loadLeadDetail,
  STAGE_COLORS,
} from "@/modules/leads/services/pipeline-manager"
import { scoringSettingsFor, SCORING_RULES } from "@/modules/leads/services/lead-scorer"
import {
  CALL_OUTCOMES,
  MANUAL_ACTIVITY_TYPES,
} from "@/modules/leads/services/activity-recorder"
import { PipelineClient } from "@/components/leads/pipeline-client"
import type {
  BoardLead,
  BoardStage,
  LeadDetail,
  ScoreBand,
  ScoreBreakdownRow,
} from "@/components/leads/pipeline-types"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("leads.pipeline_title") }
}

type SearchParams = {
  band?: string
  search?: string
  due?: string
  lead?: string
}

const BANDS: ScoreBand[] = ["hot", "warm", "cold"]

/** Scraped-lead PII is masked in demo mode, same as the table view. */
function toBoardLead(
  lead: Awaited<ReturnType<typeof getBoard>>["stages"][number]["leads"][number],
  demo: boolean
): BoardLead {
  return {
    id: lead.id,
    name: demo ? maskName(lead.name) : lead.name,
    phone: demo ? maskPhone(lead.phone) : lead.phone,
    category: lead.category,
    website: demo ? null : lead.website,
    rating: lead.rating === null ? null : Number(lead.rating),
    review_count: lead.review_count,
    score: lead.score,
    score_band: lead.score_band as ScoreBand | null,
    stage_id: lead.stage_id,
    next_follow_up_at: lead.next_follow_up_at?.toISOString() ?? null,
    last_activity_at: lead.last_activity_at?.toISOString() ?? null,
    pushed_to_contacts: lead.pushed_to_contacts,
  }
}

export default async function LeadPipelinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams

  const band = BANDS.includes(sp.band as ScoreBand) ? (sp.band as ScoreBand) : undefined
  const search = sp.search?.slice(0, 128) || undefined
  const due = sp.due === "1" || sp.due === "true"
  const leadId = Number(sp.lead) > 0 ? Number(sp.lead) : undefined
  const filters = { band, search, due: due || undefined, lead: leadId }

  if (!workspaceId) {
    return (
      <PipelineClient
        stages={[]}
        colors={STAGE_COLORS}
        filters={filters}
        scoring={{
          weights: {},
          thresholds: { hot: 70, warm: 40 },
          rules: SCORING_RULES,
        }}
        activityTypes={MANUAL_ACTIVITY_TYPES}
        callOutcomes={CALL_OUTCOMES}
        boardTotal={0}
        hotTotal={0}
        perColumn={50}
        leadDetail={null}
      />
    )
  }

  const [board, scoring, detail] = await Promise.all([
    getBoard(workspaceId, { band, search, due }),
    scoringSettingsFor(workspaceId),
    leadId ? loadLeadDetail(workspaceId, leadId) : Promise.resolve(null),
  ])

  const demo = isDemo()

  const stages: BoardStage[] = board.stages.map((stage) => ({
    id: stage.id,
    name: stage.name,
    color: stage.color,
    position: stage.position,
    is_won: stage.is_won,
    is_lost: stage.is_lost,
    total: stage.total,
    leads: stage.leads.map((l) => toBoardLead(l, demo)),
  }))

  let leadDetail: LeadDetail | null = null
  if (detail) {
    const base = toBoardLead(detail.lead, demo)
    leadDetail = {
      lead: {
        ...base,
        email: demo ? maskEmail(detail.lead.email) : detail.lead.email,
        address: demo ? null : detail.lead.address,
        score_breakdown: (detail.lead.score_breakdown as ScoreBreakdownRow[] | null) ?? null,
      },
      contactId: detail.contact?.id ?? null,
      activities: detail.activities.map((a) => ({
        id: a.id,
        type: a.type,
        // A follow-up note is free text a rep typed, so it carries exactly the
        // PII the demo mask exists to hide.
        body: demo ? maskText(a.body) : a.body,
        meta: (a.meta as Record<string, unknown> | null) ?? null,
        occurred_at: a.occurred_at.toISOString(),
        user: a.user ? { id: a.user.id, name: a.user.name } : null,
      })),
    }
  }

  return (
    <PipelineClient
      stages={stages}
      colors={STAGE_COLORS}
      filters={filters}
      scoring={{ ...scoring, rules: SCORING_RULES }}
      activityTypes={MANUAL_ACTIVITY_TYPES}
      callOutcomes={CALL_OUTCOMES}
      boardTotal={board.boardTotal}
      hotTotal={board.hotTotal}
      perColumn={board.perColumn}
      leadDetail={leadDetail}
    />
  )
}
