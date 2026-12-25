import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import {
  mailTicketCreated,
  mailTicketCreatedToAdmins,
} from "@/modules/shared/services/support-mail"

const createSchema = z.object({
  subject: z.string().trim().min(1).max(255),
  message: z.string().trim().min(1).max(10000),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
})

export const GET = handler(async () => {
  const user = await requireUser()
  const tickets = await prisma.supportTicket.findMany({
    where: { user_id: user.id },
    orderBy: { created_at: "desc" },
    include: { _count: { select: { replies: true } } },
  })
  return ok(tickets)
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, createSchema)

  const ticket = await prisma.supportTicket.create({
    data: {
      user_id: user.id,
      name: user.name,
      email: user.email,
      subject: body.subject,
      message: body.message,
      priority: body.priority ?? "normal",
      status: "open",
    },
  })

  // Acknowledgement to the reporter plus a heads-up to the admins. Best-effort:
  // a mail failure must not lose the ticket that was just created.
  await mailTicketCreated(ticket).catch((e) =>
    console.error("[support] ticket-created mail failed:", e)
  )
  await mailTicketCreatedToAdmins(ticket).catch((e) =>
    console.error("[support] admin-new mail failed:", e)
  )

  return created(ticket)
})
