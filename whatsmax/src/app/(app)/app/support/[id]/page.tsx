import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { SupportThread, type TicketDetail } from "@/components/support/support-thread"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("support_tickets.ticket_title") }
}

export default async function SupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireUserPage()
  const { id } = await params
  const ticketId = Number(id)
  if (!Number.isInteger(ticketId)) notFound()

  const ticket = await prisma.supportTicket.findFirst({
    where: { id: ticketId, user_id: user.id },
    include: { replies: { orderBy: { created_at: "asc" } } },
  })
  if (!ticket) notFound()

  const detail: TicketDetail = {
    id: ticket.id,
    name: ticket.name,
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    priority: ticket.priority,
    created_at: ticket.created_at.toISOString(),
    replies: ticket.replies.map((r) => ({
      id: r.id,
      author_name: r.author_name,
      is_staff: r.is_staff,
      message: r.message,
      created_at: r.created_at.toISOString(),
    })),
  }

  return <SupportThread ticket={detail} />
}
