import type { Prisma } from "@prisma/client"
import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { SubscriptionsClient, type SubscriptionRow } from "@/components/admin/billing/subscriptions-client"

export const metadata = { title: "Subscriptions" }

const PER_PAGE = 20

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; gateway?: string; page?: string; id?: string }>
}) {
  await requirePermissionPage("view_subscriptions")
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1

  const where: Prisma.SubscriptionWhereInput = {}
  if (sp.status) where.status = sp.status
  if (sp.gateway) where.gateway = sp.gateway
  // ?id= comes from the admin global search: show just that subscription.
  const onlyId = Number(sp.id)
  if (Number.isInteger(onlyId) && onlyId > 0) where.id = onlyId

  const [total, subscriptions, plans] = await Promise.all([
    prisma.subscription.count({ where }),
    prisma.subscription.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        plan: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { created_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.plan.findMany({
      where: { enabled: true },
      select: { id: true, name: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    }),
  ])

  const rows: SubscriptionRow[] = subscriptions.map((s) => ({
    id: s.id,
    user: s.user,
    plan: s.plan,
    status: s.status,
    gateway: s.gateway,
    starts_at: s.starts_at?.toISOString() ?? null,
    renews_at: s.renews_at?.toISOString() ?? null,
    created_at: s.created_at.toISOString(),
  }))

  return (
    <SubscriptionsClient
      subscriptions={rows}
      plans={plans}
      total={total}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      filters={{ status: sp.status, gateway: sp.gateway }}
    />
  )
}
