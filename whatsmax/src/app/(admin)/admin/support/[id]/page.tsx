import { notFound } from "next/navigation"
import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import {
  SupportTicketDetail,
  type TicketDetail,
} from "@/components/admin/content/support-ticket-detail"

export const metadata = { title: "Support ticket" }

export default async function AdminSupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePermissionPage("view_settings")
  const id = Number((await params).id)
  if (!Number.isFinite(id)) notFound()

  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      replies: { orderBy: { created_at: "asc" } },
    },
  })
  if (!ticket) notFound()

  const data: TicketDetail = {
    id: ticket.id,
    name: ticket.name,
    email: ticket.email,
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    priority: ticket.priority,
    user_name: ticket.user?.name ?? null,
    created_at: ticket.created_at.toISOString(),
    replies: ticket.replies.map((r) => ({
      id: r.id,
      author_name: r.author_name,
      is_staff: r.is_staff,
      message: r.message,
      created_at: r.created_at.toISOString(),
    })),
  }

  return <SupportTicketDetail ticket={data} />
}
