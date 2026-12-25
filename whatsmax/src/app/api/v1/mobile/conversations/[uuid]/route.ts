import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { isWhatsappWindowOpen } from "@/modules/inbox/services/inbox-service"
import { formatConversation, formatMessage } from "../../../_lib/mobile"
import { mobileHandler, abortError } from "../../../_lib/http"

type Ctx = { params: Promise<{ uuid: string }> }

/** GET /api/v1/mobile/conversations/{uuid} — full detail + first page of messages. */
export const GET = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  const { uuid } = await ctx.params

  const conversation = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    include: {
      contact: true,
      channelAccount: true,
      labels: { include: { label: true } },
    },
  })
  if (!conversation) throw abortError(404, "Conversation not found.")

  // The Conversation model has no assignedUser relation — resolve it separately.
  const assignedUser = conversation.assigned_user_id
    ? await prisma.user.findFirst({
        where: { id: conversation.assigned_user_id },
        select: { id: true, name: true, avatar: true },
      })
    : null

  const perPage = 50
  const page = Math.max(1, Number(new URL(req.url).searchParams.get("page") ?? 1) || 1)
  const [total, messages, windowOpen] = await Promise.all([
    prisma.message.count({ where: { conversation_id: conversation.id } }),
    prisma.message.findMany({
      where: { conversation_id: conversation.id },
      orderBy: { sent_at: "asc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    isWhatsappWindowOpen(conversation),
  ])

  if (conversation.unread_count > 0) {
    await prisma.conversation.update({ where: { id: conversation.id }, data: { unread_count: 0 } })
    conversation.unread_count = 0
  }

  return ok({
    conversation: await formatConversation(
      { ...conversation, assignedUser, is_whatsapp_window_open: windowOpen },
      true
    ),
    messages: messages.map(formatMessage),
    messages_meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / perPage)) },
  })
})
