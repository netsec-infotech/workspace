import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

/**
 * Conversation activity trail — port of
 * App\Modules\Inbox\Models\ConversationActivity::log() and the model hooks in
 * App\Modules\Shared\Models\Conversation (created / updated).
 *
 * Eloquent records these from model events; Prisma has no equivalent, so every
 * writer that creates a conversation or changes `assigned_user_id`, `status`
 * or `assigned_to` calls the helpers below. `actorId` is the authenticated
 * user — null means the change came from the system (automation, bot, webhook
 * or the contact themself), exactly like Laravel's `auth()->user()` lookup.
 *
 * Logging must never break the operation it describes, so nothing here throws.
 */

export type ConversationActivityType =
  | "created"
  | "assigned"
  | "transferred"
  | "unassigned"
  | "status_changed"
  | "handover"
  | "label_added"
  | "label_removed"

interface ConversationRef {
  id: number
  workspace_id: number
}

export async function logConversationActivity(
  conversation: ConversationRef,
  type: ConversationActivityType,
  meta?: Record<string, unknown> | null,
  actorId?: number | null
): Promise<void> {
  try {
    await prisma.conversationActivity.create({
      data: {
        workspace_id: conversation.workspace_id,
        conversation_id: conversation.id,
        type,
        user_id: actorId ?? null,
        meta:
          meta && Object.keys(meta).length > 0 ? (meta as Prisma.InputJsonValue) : undefined,
      },
    })
  } catch (err) {
    console.error(`[inbox] activity log failed (${type}):`, err)
  }
}

/** Conversation `created` hook — call right after prisma.conversation.create. */
export async function logConversationCreated(
  conversation: ConversationRef & { status?: string | null },
  actorId?: number | null,
  extraMeta?: Record<string, unknown>
): Promise<void> {
  await logConversationActivity(
    conversation,
    "created",
    { status: conversation.status ?? "open", ...(extraMeta ?? {}) },
    actorId
  )
}

interface TrackedFields {
  assigned_user_id?: number | null
  status?: string | null
  assigned_to?: string | null
}

/**
 * Conversation `updated` hook (Conversation::recordActivityChanges). Pass the
 * row as it was before the update and the fields that were written; only real
 * changes are logged.
 */
export async function logConversationChanges(
  before: ConversationRef & TrackedFields,
  after: TrackedFields,
  actorId?: number | null,
  /** Merged into every row's meta — e.g. `{ source: "automation", automation_id }`. */
  extraMeta?: Record<string, unknown>
): Promise<void> {
  const extra = extraMeta ?? {}
  try {
    if (
      after.assigned_user_id !== undefined &&
      (after.assigned_user_id ?? null) !== (before.assigned_user_id ?? null)
    ) {
      const fromId = before.assigned_user_id ?? null
      const toId = after.assigned_user_id ?? null
      const ids = [fromId, toId].filter((v): v is number => typeof v === "number")
      const users = ids.length
        ? await prisma.user.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true },
          })
        : []
      const nameOf = (id: number | null) =>
        id ? (users.find((u) => u.id === id)?.name ?? null) : null
      const type = !fromId && toId ? "assigned" : fromId && !toId ? "unassigned" : "transferred"
      await logConversationActivity(
        before,
        type,
        { from_id: fromId, from_name: nameOf(fromId), to_id: toId, to_name: nameOf(toId), ...extra },
        actorId
      )
    }

    if (after.status != null && after.status !== before.status) {
      await logConversationActivity(
        before,
        "status_changed",
        { from: before.status ?? null, to: after.status, ...extra },
        actorId
      )
    }

    if (after.assigned_to != null && after.assigned_to !== before.assigned_to) {
      await logConversationActivity(
        before,
        "handover",
        { from: before.assigned_to ?? null, to: after.assigned_to, ...extra },
        actorId
      )
    }
  } catch (err) {
    console.error("[inbox] activity change log failed:", err)
  }
}

/** GET …/activities — newest first, capped at 200 (ConversationActivityController@index). */
export async function listConversationActivities(conversationId: number) {
  const rows = await prisma.conversationActivity.findMany({
    where: { conversation_id: conversationId },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: 200,
  })
  const userIds = [...new Set(rows.map((r) => r.user_id).filter((v): v is number => !!v))]
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      })
    : []
  const byId = new Map(users.map((u) => [u.id, u]))
  return rows.map((r) => ({
    id: r.id,
    conversation_id: r.conversation_id,
    type: r.type,
    user_id: r.user_id,
    meta: r.meta ?? null,
    created_at: r.created_at,
    user: r.user_id ? (byId.get(r.user_id) ?? null) : null,
  }))
}
