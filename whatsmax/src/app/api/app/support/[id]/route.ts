import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"

type Ctx = { params: Promise<{ id: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  const { id } = await ctx.params
  const ticket = await prisma.supportTicket.findFirst({
    where: { id: numericParam(id, "Ticket"), user_id: user.id },
    include: { replies: { orderBy: { created_at: "asc" } } },
  })
  if (!ticket) throw notFound("Ticket not found.")
  return ok(ticket)
})
