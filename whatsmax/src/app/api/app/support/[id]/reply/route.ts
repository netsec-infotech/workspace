import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, notFound, forbidden, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { mailReplyToAdmins } from "@/modules/shared/services/support-mail"

type Ctx = { params: Promise<{ id: string }> }

const replySchema = z.object({
  message: z.string().trim().min(1).max(10000),
})

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const ticket = await prisma.supportTicket.findFirst({
    where: { id: numericParam(id, "Ticket"), user_id: user.id },
  })
  if (!ticket) throw notFound("Ticket not found.")
  if (ticket.status === "closed") throw forbidden("Ticket is closed.")

  const body = await parseBody(req, replySchema)

  const reply = await prisma.supportReply.create({
    data: {
      ticket_id: ticket.id,
      user_id: user.id,
      author_name: user.name,
      is_staff: false,
      message: body.message,
    },
  })

  // Touch the ticket so "updated" reflects the latest activity.
  await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: { updated_at: new Date() },
  })

  await mailReplyToAdmins(ticket, body.message).catch((e) =>
    console.error("[support] reply-to-admins mail failed:", e)
  )

  return created(reply)
})
