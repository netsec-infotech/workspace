import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { mailTicketCreated } from "@/modules/shared/services/support-mail"

const querySchema = z.object({
  status: z.enum(["open", "in_progress", "closed"]).optional(),
})

export const GET = handler(async (req) => {
  await requirePermission("view_settings")
  const { status } = parseQuery(req, querySchema)

  const tickets = await prisma.supportTicket.findMany({
    where: status ? { status } : undefined,
    orderBy: { created_at: "desc" },
    include: {
      user: { select: { id: true, name: true, email: true } },
      _count: { select: { replies: true } },
    },
  })

  return ok(
    tickets.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      replies_count: t._count.replies,
      user: t.user,
      created_at: t.created_at.toISOString(),
      updated_at: t.updated_at.toISOString(),
    }))
  )
})

const createSchema = z.object({
  user_id: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  subject: z.string().trim().min(1).max(255),
  message: z.string().trim().min(1).max(10000),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional().nullable(),
})

/** Open a ticket on a customer's behalf — mirrors Admin SupportTicketController@store. */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const body = await parseBody(req, createSchema)

  let name = body.name
  let email = body.email
  if (body.user_id) {
    // If linked to a customer, trust the DB record for name/email integrity.
    const customer = await prisma.user.findUnique({
      where: { id: body.user_id },
      select: { name: true, email: true },
    })
    if (!customer) return fail("The selected customer does not exist.", 422, { errors: { user_id: ["The selected user is invalid."] } })
    name = customer.name
    email = customer.email
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      user_id: body.user_id ?? null,
      name,
      email,
      subject: body.subject,
      message: body.message,
      priority: body.priority ?? "normal",
      status: "open",
    },
  })

  // support_ticket_created acknowledgement — best effort, never fails the request.
  await mailTicketCreated(ticket).catch((e) =>
    console.error("[support] support_ticket_created mail failed:", (e as Error).message)
  )

  await logAdmin(
    admin,
    "support.ticket_created",
    { type: "SupportTicket", id: ticket.id, user_id: ticket.user_id, meta: { subject: ticket.subject, email } },
    req
  )
  return created({ id: ticket.id, redirect: `/admin/support/${ticket.id}` })
})
