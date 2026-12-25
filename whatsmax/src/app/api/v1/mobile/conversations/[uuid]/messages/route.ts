import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { formatMessage } from "../../../../_lib/mobile"
import { mobileHandler, abortError } from "../../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** GET /api/v1/mobile/conversations/{uuid}/messages — paginated history (50/page). */
export const GET = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  const { uuid } = await ctx.params

  const conversation = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!conversation) throw abortError(404, "Conversation not found.")

  const perPage = 50
  const page = Math.max(1, Number(new URL(req.url).searchParams.get("page") ?? 1) || 1)
  const [total, messages] = await Promise.all([
    prisma.message.count({ where: { conversation_id: conversation.id } }),
    prisma.message.findMany({
      where: { conversation_id: conversation.id },
      orderBy: { sent_at: "asc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok({
    data: messages.map(formatMessage),
    meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / perPage)) },
  })
})
