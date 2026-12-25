import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { mailReplyToClient } from "@/modules/shared/services/support-mail"

type Ctx = { params: Promise<{ id: string }> }

const replySchema = z.object({
  message: z.string().trim().min(1).max(10000),
})

export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("view_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Support")

  const ticket = await prisma.supportTicket.findUnique({ where: { id } })
  if (!ticket) throw notFound("Ticket not found.")

  const body = await parseBody(req, replySchema)

  const reply = await prisma.supportReply.create({
    data: {
      ticket_id: ticket.id,
      user_id: null,
      author_name: admin.name,
      is_staff: true,
      message: body.message,
    },
  })

  await prisma.supportTicket.update({ where: { id: ticket.id }, data: { updated_at: new Date() } })

  await mailReplyToClient(ticket, admin.name, body.message).catch((e) =>
    console.error("[support] reply-to-client mail failed:", e)
  )

  return created({
    id: reply.id,
    author_name: reply.author_name,
    is_staff: reply.is_staff,
    message: reply.message,
    created_at: reply.created_at.toISOString(),
  })
})
