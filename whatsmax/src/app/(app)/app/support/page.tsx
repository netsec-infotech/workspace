import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { SupportClient, type TicketRow } from "@/components/support/support-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("support_tickets.title") }
}

const PER_PAGE = 15

/** Support ticket list (SupportTicketController@index: 15 per page + stats over all tickets). */
export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const user = await requireUserPage()
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page ?? "1") || 1)

  const where = { user_id: user.id }
  const [total, tickets, counts] = await Promise.all([
    prisma.supportTicket.count({ where }),
    prisma.supportTicket.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { _count: { select: { replies: true } } },
    }),
    prisma.supportTicket.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ])

  const rows: TicketRow[] = tickets.map((t) => ({
    id: t.id,
    subject: t.subject,
    status: t.status,
    priority: t.priority,
    replies_count: t._count.replies,
    created_at: t.created_at.toISOString(),
    updated_at: t.updated_at.toISOString(),
  }))

  const countFor = (status: string) =>
    counts.find((c) => c.status === status)?._count._all ?? 0
  const stats = {
    total,
    open: countFor("open"),
    in_progress: countFor("in_progress"),
    closed: countFor("closed"),
  }

  return (
    <SupportClient
      tickets={rows}
      stats={stats}
      pagination={{ page, last_page: Math.max(1, Math.ceil(total / PER_PAGE)), total }}
    />
  )
}
