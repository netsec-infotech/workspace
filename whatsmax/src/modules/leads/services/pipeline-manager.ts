import type { Lead, LeadPipelineStage, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"
import { recordQualified, recordStageChanged } from "./activity-recorder"
import { scoreLead, scoringSettingsFor, type ScoreBand } from "./lead-scorer"

/**
 * Kanban pipeline for scraped leads — port of
 * App\Modules\Leads\Services\PipelineManager.
 */

/**
 * Seeded for a workspace the first time it opens the board, ordered as they
 * appear left to right.
 */
export const STAGE_DEFAULTS = [
  { name: "New", color: "neutral", is_won: false, is_lost: false },
  { name: "Contacted", color: "blue", is_won: false, is_lost: false },
  { name: "Qualified", color: "violet", is_won: false, is_lost: false },
  { name: "Won", color: "emerald", is_won: true, is_lost: false },
  { name: "Lost", color: "coral", is_won: false, is_lost: true },
] as const

/** Selectable stage colours — mirrored by STAGE_COLORS in the React board. */
export const STAGE_COLORS = [
  "neutral",
  "blue",
  "violet",
  "emerald",
  "amber",
  "coral",
] as const

/**
 * Leads scraped before the pipeline existed have no stage_id. Give them the
 * first stage for real, rather than letting the board merely draw them in column
 * one — otherwise the column count disagrees with the database, and reordering
 * the stages would silently relocate every one of them.
 *
 * board_position stays 0: board ordering falls back to score, which is the order
 * they should appear in anyway.
 */
async function adoptUnstagedLeads(workspaceId: number, first: LeadPipelineStage): Promise<void> {
  await prisma.lead.updateMany({
    where: { workspace_id: workspaceId, stage_id: null },
    data: { stage_id: first.id, stage_changed_at: new Date() },
  })
}

/**
 * Stages for a workspace, seeding the defaults on first use so the board is
 * never empty and no tenant has to build a pipeline before seeing one.
 */
export async function stagesFor(workspaceId: number): Promise<LeadPipelineStage[]> {
  const order: Prisma.LeadPipelineStageOrderByWithRelationInput[] = [
    { position: "asc" },
    { id: "asc" },
  ]

  let stages = await prisma.leadPipelineStage.findMany({
    where: { workspace_id: workspaceId },
    orderBy: order,
  })

  if (stages.length === 0) {
    await prisma.leadPipelineStage.createMany({
      data: STAGE_DEFAULTS.map((d, i) => ({ ...d, workspace_id: workspaceId, position: i })),
    })
    stages = await prisma.leadPipelineStage.findMany({
      where: { workspace_id: workspaceId },
      orderBy: order,
    })
  }

  if (stages[0]) await adoptUnstagedLeads(workspaceId, stages[0])

  return stages
}

export async function firstStage(workspaceId: number): Promise<LeadPipelineStage | null> {
  const stages = await stagesFor(workspaceId)
  return stages[0] ?? null
}

export async function nextStagePosition(workspaceId: number): Promise<number> {
  const max = await prisma.leadPipelineStage.aggregate({
    where: { workspace_id: workspaceId },
    _max: { position: true },
  })
  return (max._max.position ?? -1) + 1
}

/** The contact a lead was pushed to, if any. Automations act on contacts. */
async function contactIdFor(leadId: number): Promise<number | null> {
  const contact = await prisma.contact.findFirst({
    where: { lead_id: leadId },
    select: { id: true },
    orderBy: { id: "asc" },
  })
  return contact?.id ?? null
}

/**
 * Move a lead to a stage and slot it at `position` within that column.
 *
 * Positions are only ever compared, never required to be gapless, so the two
 * statements below are the whole job — nudge everything at or after the target
 * index down, then drop the lead in. Renumbering the column to 0..n-1 instead
 * would cost one UPDATE per card in it and buy nothing.
 *
 * Emits lead.stage_changed only on an actual stage change — reordering within a
 * column is not a pipeline event.
 */
export async function moveLead(
  lead: Lead,
  stage: LeadPipelineStage,
  position: number
): Promise<Lead> {
  const changedStage = lead.stage_id !== stage.id

  let from: string | null = null
  if (changedStage && lead.stage_id) {
    const previous = await prisma.leadPipelineStage.findUnique({
      where: { id: lead.stage_id },
      select: { name: true },
    })
    from = previous?.name ?? null
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Open a gap at the target index in the destination column.
    await tx.lead.updateMany({
      where: {
        workspace_id: lead.workspace_id,
        stage_id: stage.id,
        id: { not: lead.id },
        board_position: { gte: position },
      },
      data: { board_position: { increment: 1 } },
    })

    return tx.lead.update({
      where: { id: lead.id },
      data: {
        stage_id: stage.id,
        board_position: position,
        ...(changedStage ? { stage_changed_at: new Date() } : {}),
      },
    })
  })

  if (changedStage) {
    await recordStageChanged(lead, from, stage.name)

    // A lead only has a contact once it has been pushed to contacts. Without one
    // there is nobody for the automation's send/tag actions to act on, so the
    // Laravel listener drops the event — mirrored here.
    const contactId = await contactIdFor(lead.id)
    if (contactId) {
      const payload = {
        workspace_id: lead.workspace_id,
        contact_id: contactId,
        context: {
          lead_id: String(lead.id),
          lead_stage_from: from ?? "",
          lead_stage_to: stage.name,
        },
      }
      await emitDomainEvent("lead.stage_changed", payload)

      // Reaching a terminal stage is its own trigger, so a tenant can wire "won"
      // or "lost" follow-up without a condition node on the stage name.
      if (stage.is_won) await emitDomainEvent("lead.won", payload)
      if (stage.is_lost) await emitDomainEvent("lead.lost", payload)
    }
  }

  return updated
}

/**
 * Rescore a lead and persist the result. Returns true when the lead newly became
 * hot, which is what the lead.qualified trigger reports.
 */
export async function rescoreLead(
  lead: Lead,
  settings?: Awaited<ReturnType<typeof scoringSettingsFor>>
): Promise<boolean> {
  const resolved = settings ?? (await scoringSettingsFor(lead.workspace_id))
  const wasHot = lead.score_band === "hot"
  const result = scoreLead(lead, resolved)

  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      score: result.score,
      score_band: result.band as ScoreBand,
      score_breakdown: result.breakdown as unknown as Prisma.InputJsonValue,
      scored_at: new Date(),
    },
  })

  const becameHot = result.band === "hot" && !wasHot
  if (!becameHot) return false

  await recordQualified(lead, result.score)

  const contactId = await contactIdFor(lead.id)
  if (contactId) {
    await emitDomainEvent("lead.qualified", {
      workspace_id: lead.workspace_id,
      contact_id: contactId,
      context: {
        lead_id: String(lead.id),
        lead_score: String(result.score),
        lead_band: result.band,
      },
    })
  }

  return true
}

/**
 * Rescore every lead in a workspace. Chunked by id so a tenant with tens of
 * thousands of leads never loads them all at once. Settings are resolved once —
 * they are per-workspace, not per-lead.
 *
 * @returns number of leads rescored
 */
export async function rescoreWorkspace(workspaceId: number): Promise<number> {
  const settings = await scoringSettingsFor(workspaceId)
  const CHUNK = 200
  let cursor = 0
  let count = 0

  for (;;) {
    const leads = await prisma.lead.findMany({
      where: { workspace_id: workspaceId, id: { gt: cursor } },
      orderBy: { id: "asc" },
      take: CHUNK,
    })
    if (leads.length === 0) break

    for (const lead of leads) {
      await rescoreLead(lead, settings)
      count++
    }
    cursor = leads[leads.length - 1].id
  }

  return count
}

/**
 * Delete a stage, moving any leads it holds to `fallback` so a tenant cannot
 * lose leads by tidying their board.
 */
export async function deleteStage(
  stage: LeadPipelineStage,
  fallback: LeadPipelineStage
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Both columns number from 0, so a plain reassign would interleave the two
    // sets. Shifting the arrivals past the fallback's last card keeps each
    // group's own order and appends them.
    const max = await tx.lead.aggregate({
      where: { workspace_id: fallback.workspace_id, stage_id: fallback.id },
      _max: { board_position: true },
    })
    const offset = (max._max.board_position ?? -1) + 1

    await tx.lead.updateMany({
      where: { stage_id: stage.id },
      data: { stage_id: fallback.id, board_position: { increment: offset } },
    })

    await tx.leadPipelineStage.delete({ where: { id: stage.id } })
  })
}

export async function reorderStages(workspaceId: number, orderedIds: number[]): Promise<void> {
  await prisma.$transaction(
    orderedIds.map((id, position) =>
      prisma.leadPipelineStage.updateMany({
        where: { workspace_id: workspaceId, id },
        data: { position },
      })
    )
  )
}

// ---- Board read ------------------------------------------------------------

/**
 * Cards fetched per column. Beyond this the column reports its true total and
 * the tenant narrows with search or the band/due filters — a kanban that renders
 * 5,000 cards is unusable long before it is slow.
 */
export const CARDS_PER_COLUMN = 50

export interface BoardFilters {
  band?: ScoreBand
  search?: string
  due?: boolean
}

/** Board query with the tenant's filters applied. */
function filteredWhere(workspaceId: number, filters: BoardFilters): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = { workspace_id: workspaceId }

  if (filters.band) where.score_band = filters.band
  if (filters.due) where.next_follow_up_at = { not: null, lte: new Date() }
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { phone: { contains: filters.search } },
      { category: { contains: filters.search } },
    ]
  }

  return where
}

/**
 * The whole board: stages with their top slice of cards plus each column's true
 * total.
 *
 * A workspace accumulates leads forever (60 per scrape, no cap), so the board
 * must never fetch the lot — thousands of rows would be thousands of DOM cards
 * and a multi-megabyte payload. Header counts come from grouped counts over the
 * whole board rather than by summing the capped columns, which would undercount.
 */
export async function getBoard(workspaceId: number, filters: BoardFilters) {
  const stages = await stagesFor(workspaceId)
  const where = filteredWhere(workspaceId, filters)

  const [grouped, hotTotal] = await Promise.all([
    prisma.lead.groupBy({ by: ["stage_id"], where, _count: { _all: true } }),
    prisma.lead.count({ where: { ...where, score_band: "hot" } }),
  ])

  const totals = new Map<number, number>()
  for (const row of grouped) {
    if (row.stage_id !== null) totals.set(row.stage_id, row._count._all)
  }

  const columns = await Promise.all(
    stages.map(async (stage) => ({
      ...stage,
      total: totals.get(stage.id) ?? 0,
      leads: await prisma.lead.findMany({
        where: { ...where, stage_id: stage.id },
        // Board order: manual position first, then highest score, newest as the
        // final tiebreak.
        orderBy: [{ board_position: "asc" }, { score: "desc" }, { id: "desc" }],
        take: CARDS_PER_COLUMN,
      }),
    }))
  )

  const boardTotal = grouped.reduce((sum, row) => sum + row._count._all, 0)

  return { stages: columns, boardTotal, hotTotal, perColumn: CARDS_PER_COLUMN }
}

/** One lead plus its follow-up history, for the detail modal. */
export async function leadDetail(workspaceId: number, leadId: number) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, workspace_id: workspaceId },
    include: { stage: { select: { id: true, name: true } } },
  })
  if (!lead) return null

  const [activities, contact] = await Promise.all([
    prisma.leadActivity.findMany({
      where: { lead_id: lead.id },
      orderBy: [{ occurred_at: "desc" }, { id: "desc" }],
      take: 100,
    }),
    prisma.contact.findFirst({
      where: { lead_id: lead.id },
      select: { id: true },
      orderBy: { id: "asc" },
    }),
  ])

  const userIds = [...new Set(activities.map((a) => a.user_id).filter((id): id is number => !!id))]
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      })
    : []
  const userById = new Map(users.map((u) => [u.id, u]))

  return {
    lead,
    contact,
    activities: activities.map((a) => ({
      ...a,
      user: a.user_id ? (userById.get(a.user_id) ?? null) : null,
    })),
  }
}
