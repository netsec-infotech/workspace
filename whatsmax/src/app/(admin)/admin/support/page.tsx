import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { SupportListClient, type TicketRow } from "@/components/admin/content/support-list-client"

export const metadata = { title: "Support tickets" }

const STATUSES = ["open", "in_progress", "closed"] as const
type Status = (typeof STATUSES)[number]

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  await requirePermissionPage("view_settings")
  const { status } = await searchParams
  const filter = STATUSES.includes(status as Status) ? (status as Status) : undefined

  const [rows, total, open, inProgress, closed] = await Promise.all([
    prisma.supportTicket.findMany({
      where: filter ? { status: filter } : undefined,
      orderBy: { created_at: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        _count: { select: { replies: true } },
      },
    }),
    prisma.supportTicket.count(),
    prisma.supportTicket.count({ where: { status: "open" } }),
    prisma.supportTicket.count({ where: { status: "in_progress" } }),
    prisma.supportTicket.count({ where: { status: "closed" } }),
  ])

  const tickets: TicketRow[] = rows.map((t) => ({
    id: t.id,
    name: t.name,
    email: t.email,
    subject: t.subject,
    status: t.status,
    priority: t.priority,
    replies_count: t._count.replies,
    user_name: t.user?.name ?? null,
    created_at: t.created_at.toISOString(),
  }))

  return (
    <SupportListClient
      tickets={tickets}
      stats={{ total, open, in_progress: inProgress, closed }}
      status={filter ?? "all"}
    />
  )
}
