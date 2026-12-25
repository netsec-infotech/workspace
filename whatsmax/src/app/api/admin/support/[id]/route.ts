import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

type Ctx = { params: Promise<{ id: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requirePermission("view_settings")
  const id = numericParam((await ctx.params).id, "Support")

  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      replies: {
        orderBy: { created_at: "asc" },
        include: { user: { select: { id: true, name: true } } },
      },
    },
  })
  if (!ticket) throw notFound("Ticket not found.")

  return ok({
    id: ticket.id,
    name: ticket.name,
    email: ticket.email,
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    priority: ticket.priority,
    user: ticket.user,
    created_at: ticket.created_at.toISOString(),
    updated_at: ticket.updated_at.toISOString(),
    replies: ticket.replies.map((r) => ({
      id: r.id,
      author_name: r.author_name,
      is_staff: r.is_staff,
      message: r.message,
      created_at: r.created_at.toISOString(),
    })),
  })
})
