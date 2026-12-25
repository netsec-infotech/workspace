import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

/**
 * Single way in for lead follow-up history — port of
 * App\Modules\Leads\Services\ActivityRecorder. Everything that writes a timeline
 * entry also refreshes the lead's last_activity_at, so the two can never drift.
 */

/** Things a person logs by hand. Mirrored by the log form in the board client. */
export const MANUAL_ACTIVITY_TYPES = ["note", "call", "whatsapp", "email", "meeting"] as const

/** Things the app records on its own. A user may never post these. */
export const SYSTEM_ACTIVITY_TYPES = [
  "created",
  "stage_changed",
  "qualified",
  "pushed_to_contacts",
  "rescored",
] as const

/**
 * Outcomes offered when logging a call — kept as a fixed list rather than free
 * text so the timeline stays scannable and could later be counted on.
 */
export const CALL_OUTCOMES = [
  "answered",
  "no_answer",
  "voicemail",
  "wrong_number",
  "not_interested",
  "interested",
] as const

export type ManualActivityType = (typeof MANUAL_ACTIVITY_TYPES)[number]
export type CallOutcome = (typeof CALL_OUTCOMES)[number]

export function isSystemActivity(type: string): boolean {
  return (SYSTEM_ACTIVITY_TYPES as readonly string[]).includes(type)
}

interface LeadRef {
  id: number
  workspace_id: number
}

/**
 * Write a timeline entry and stamp the lead's last_activity_at.
 *
 * `userId` is null for system entries — a queued job has no acting user, and
 * attributing "qualified" to whoever happened to open the board would be a lie.
 */
export async function recordActivity(
  lead: LeadRef,
  type: string,
  body: string | null = null,
  meta: Record<string, unknown> = {},
  userId: number | null = null
) {
  const now = new Date()
  const hasMeta = Object.keys(meta).length > 0

  const activity = await prisma.leadActivity.create({
    data: {
      workspace_id: lead.workspace_id,
      lead_id: lead.id,
      user_id: userId,
      type,
      body,
      meta: hasMeta ? (meta as Prisma.InputJsonValue) : Prisma.JsonNull,
      occurred_at: now,
    },
  })

  // Denormalised onto the lead so the board can show staleness without loading
  // every lead's timeline.
  await prisma.lead.update({
    where: { id: lead.id },
    data: { last_activity_at: now },
  })

  return activity
}

export function recordStageChanged(lead: LeadRef, from: string | null, to: string) {
  return recordActivity(lead, "stage_changed", null, { from, to })
}

/** Scoring runs in the leads queue as well as on demand, so never assume a user. */
export function recordQualified(lead: LeadRef, score: number) {
  return recordActivity(lead, "qualified", null, { score }, null)
}

export function recordCreated(lead: LeadRef, source: string | null = null) {
  return recordActivity(lead, "created", null, source ? { source } : {}, null)
}

export function recordPushedToContacts(
  lead: LeadRef,
  contactId: number,
  userId: number | null = null
) {
  return recordActivity(lead, "pushed_to_contacts", null, { contact_id: contactId }, userId)
}
