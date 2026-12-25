import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { sendTemplatedMail } from "@/lib/mail-templates"

/**
 * Support-ticket notification emails — port of the sendWithTemplate() blocks in
 * the Laravel Client/Admin SupportTicketController.
 *
 * Every send is best-effort: a mail failure must never fail the request that
 * created the ticket or reply.
 */

const appUrl = () => (env.appUrl || "").replace(/\/$/, "")

const clientTicketUrl = (ticketId: number) => `${appUrl()}/app/support/${ticketId}`
const adminTicketUrl = (ticketId: number) => `${appUrl()}/admin/support/${ticketId}`

function ucfirst(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value
}

/** Active admins, who receive the staff-side copies. */
async function activeAdmins(): Promise<{ email: string }[]> {
  return prisma.adminUser.findMany({
    where: { status: { in: ["ACTIVE", "active"] } },
    select: { email: true },
  })
}

interface TicketRef {
  id: number
  subject: string
  message: string
  priority: string
  email: string
  name: string | null
}

/** Acknowledgement to the person who opened the ticket. */
export async function mailTicketCreated(ticket: TicketRef): Promise<void> {
  await sendTemplatedMail("support_ticket_created", ticket.email, {
    user_name: ticket.name,
    ticket_id: ticket.id,
    ticket_subject: ticket.subject,
    ticket_priority: ucfirst(ticket.priority),
    ticket_url: clientTicketUrl(ticket.id),
  })
}

/** Heads-up to every active admin that a new ticket landed. */
export async function mailTicketCreatedToAdmins(ticket: TicketRef): Promise<void> {
  const admins = await activeAdmins()
  for (const admin of admins) {
    await sendTemplatedMail("support_ticket_admin_new", admin.email, {
      ticket_id: ticket.id,
      user_name: ticket.name,
      user_email: ticket.email,
      ticket_subject: ticket.subject,
      ticket_priority: ucfirst(ticket.priority),
      ticket_message: ticket.message,
      ticket_url: adminTicketUrl(ticket.id),
    })
  }
}

/** Staff replied — tell the client. */
export async function mailReplyToClient(
  ticket: Pick<TicketRef, "id" | "subject" | "email" | "name">,
  staffName: string,
  message: string
): Promise<void> {
  await sendTemplatedMail("support_ticket_reply_client", ticket.email, {
    user_name: ticket.name,
    ticket_id: ticket.id,
    ticket_subject: ticket.subject,
    staff_name: staffName,
    reply_message: message,
    ticket_url: clientTicketUrl(ticket.id),
  })
}

/** Client replied — tell the admins. */
export async function mailReplyToAdmins(
  ticket: Pick<TicketRef, "id" | "subject" | "email" | "name">,
  message: string
): Promise<void> {
  const admins = await activeAdmins()
  for (const admin of admins) {
    await sendTemplatedMail("support_ticket_reply_admin", admin.email, {
      ticket_id: ticket.id,
      user_name: ticket.name,
      user_email: ticket.email,
      ticket_subject: ticket.subject,
      reply_message: message,
      ticket_url: adminTicketUrl(ticket.id),
    })
  }
}

/** Status moved (open → pending → closed …) — tell the client. */
export async function mailStatusChanged(
  ticket: Pick<TicketRef, "id" | "subject" | "email" | "name">,
  newStatus: string
): Promise<void> {
  await sendTemplatedMail("support_ticket_status_changed", ticket.email, {
    user_name: ticket.name,
    ticket_id: ticket.id,
    ticket_subject: ticket.subject,
    new_status: ucfirst(newStatus.replace(/_/g, " ")),
    ticket_url: clientTicketUrl(ticket.id),
  })
}
