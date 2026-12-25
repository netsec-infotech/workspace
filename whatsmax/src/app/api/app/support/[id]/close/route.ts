import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const ticket = await prisma.supportTicket.findFirst({
    where: { id: numericParam(id, "Ticket"), user_id: user.id },
  })
  if (!ticket) throw notFound("Ticket not found.")

  const updated = await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: { status: "closed" },
  })
  return ok(updated)
})
