import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { serializeConversation } from "../_lib/resources"
import { v1Handler } from "../_lib/http"
import { cursorCollection, decodeCursor, requestPath, sliceCursorPage } from "../_lib/pagination"

/**
 * Keyset condition for `ORDER BY last_message_at DESC, id DESC` (MySQL sorts
 * NULLs last when descending). Laravel's cursor keys on last_message_at alone;
 * `id` is added as a tie-breaker so rows sharing a timestamp are never skipped.
 */
function afterCursor(at: Date | null, id: number): Prisma.ConversationWhereInput {
  if (at === null) return { last_message_at: null, id: { lt: id } }
  return {
    OR: [
      { last_message_at: { lt: at } },
      { last_message_at: at, id: { lt: id } },
      { last_message_at: null },
    ],
  }
}

function beforeCursor(at: Date | null, id: number): Prisma.ConversationWhereInput {
  if (at === null) {
    return { OR: [{ last_message_at: { not: null } }, { last_message_at: null, id: { gt: id } }] }
  }
  return { OR: [{ last_message_at: { gt: at } }, { last_message_at: at, id: { gt: id } }] }
}

/** GET /api/v1/conversations — cursor-paginated; filterable by channel / status / assigned_to. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "conversations:read")
  const sp = new URL(req.url).searchParams
  const perPage = 25

  const where: Prisma.ConversationWhereInput = { workspace_id: workspaceId }
  const channel = sp.get("channel")
  if (channel) where.channelAccount = { channel: channel as never }
  const status = sp.get("status")
  if (status) where.status = status as never
  const assignedTo = sp.get("assigned_to")
  if (assignedTo) where.assigned_user_id = Number(assignedTo) || 0

  // cursorPaginate(25) on `latest('last_message_at')` — ConversationApiController@index.
  const cursor = decodeCursor(sp.get("cursor"))
  const backwards = cursor !== null && !cursor.next
  const conditions: Prisma.ConversationWhereInput[] = [where]
  if (cursor) {
    const id = Number(cursor.params.id)
    const rawAt = cursor.params.last_message_at
    const at = rawAt === null || rawAt === undefined ? null : new Date(rawAt)
    if (Number.isInteger(id) && (at === null || !Number.isNaN(at.getTime()))) {
      conditions.push(backwards ? beforeCursor(at, id) : afterCursor(at, id))
    }
  }

  // Prisma's default NULL placement on MySQL matches the engine (NULLs first
  // ascending, last descending), so the reversed query mirrors the forward one.
  const dir = backwards ? "asc" : "desc"
  const rows = await prisma.conversation.findMany({
    where: { AND: conditions },
    include: { channelAccount: true },
    orderBy: [{ last_message_at: dir }, { id: dir }],
    take: perPage + 1,
  })
  const page = sliceCursorPage(rows, perPage, cursor, (c) => ({
    last_message_at: c.last_message_at ? c.last_message_at.toISOString() : null,
    id: c.id,
  }))

  return ok(
    cursorCollection(page.items.map(serializeConversation), {
      path: requestPath(req),
      perPage,
      nextCursor: page.nextCursor,
      prevCursor: page.prevCursor,
    })
  )
})
