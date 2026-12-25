import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../../../../_lib/resources"
import { userAvatarUrl } from "../../../../_lib/mobile"
import { mobileNoteSchema } from "../../../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

async function resolveConversation(workspaceId: number, uuid: string) {
  const c = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!c) throw abortError(404, "Conversation not found.")
  return c
}

/** GET /api/v1/mobile/conversations/{uuid}/notes — internal notes, newest first. */
export const GET = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  const { uuid } = await ctx.params
  const conversation = await resolveConversation(workspaceId, uuid)

  const notes = await prisma.internalNote.findMany({
    where: { conversation_id: conversation.id },
    include: { user: { select: { id: true, name: true, avatar: true } } },
    orderBy: { created_at: "desc" },
  })

  return ok({
    data: await Promise.all(
      notes.map(async (n) => ({
        id: n.id,
        body: n.body,
        user: n.user
          ? { id: n.user.id, name: n.user.name, avatar: await userAvatarUrl(n.user.avatar) }
          : null,
        created_at: iso(n.created_at),
      }))
    ),
  })
})

/** POST /api/v1/mobile/conversations/{uuid}/notes — add an internal note. */
export const POST = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const conversation = await resolveConversation(workspaceId, uuid)
  const data = await parseInput(req, mobileNoteSchema)

  const note = await prisma.internalNote.create({
    data: { conversation_id: conversation.id, user_id: user.id, body: data.body },
  })

  return created({
    id: note.id,
    body: note.body,
    user: { id: user.id, name: user.name },
    created_at: iso(note.created_at),
  })
})
