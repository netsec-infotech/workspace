import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { serializeMessage } from "../../../_lib/resources"
import { v1Handler, apiError, idParam } from "../../../_lib/http"
import { pageParam, requestPath, resourceCollection } from "../../../_lib/pagination"

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/v1/conversations/{id}/messages — thread messages (50/page, oldest first). */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "conversations:read")
  const { id } = await ctx.params

  const conversation = await prisma.conversation.findFirst({
    where: { id: idParam(id, "Conversation"), workspace_id: workspaceId },
  })
  if (!conversation) throw apiError(404, "Conversation not found.")

  const perPage = 50
  const page = pageParam(req)
  const where = { conversation_id: conversation.id }

  const [total, rows] = await Promise.all([
    prisma.message.count({ where }),
    prisma.message.findMany({
      where,
      orderBy: [{ sent_at: "asc" }, { id: "asc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok(resourceCollection(rows.map(serializeMessage), { page, perPage, total, path: requestPath(req) }))
})
