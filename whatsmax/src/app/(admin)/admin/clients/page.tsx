import type { Prisma } from "@prisma/client"
import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { effectivePlanFallback } from "@/modules/admin/clients"
import { ClientsClient } from "@/components/admin/billing/clients-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("admin.clients") }
}

const PER_PAGE = 20

export default async function AdminClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string; id?: string; users?: string }>
}) {
  await requirePermissionPage("view_clients")
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1

  // ?id= comes from the admin global search: show just that client.
  const onlyId = Number(sp.id)
  const where: Prisma.ClientWhereInput =
    Number.isInteger(onlyId) && onlyId > 0
      ? { id: onlyId }
      : sp.search
        ? { OR: [{ name: { contains: sp.search } }, { email: { contains: sp.search } }] }
        : {}

  const [total, clients, plans] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      include: {
        subscriptions: {
          where: { status: "active" },
          include: { plan: { select: { name: true } } },
          orderBy: { id: "desc" },
          take: 1,
        },
      },
      orderBy: { name: "asc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.plan.findMany({
      where: { enabled: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
  ])

  // Effective plan fallback (Client::effectivePlan): a user's own active or
  // trialing Subscription when there is no admin-assigned ClientSubscription.
  const fallback = await effectivePlanFallback(clients.filter((c) => !c.subscriptions[0]).map((c) => c.id))

  const rows = clients.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    address: c.address,
    status: c.status,
    base_currency: c.base_currency,
    currency_symbol: c.currency_symbol,
    currency_position: c.currency_position,
    subscription: c.subscriptions[0]?.plan
      ? { name: c.subscriptions[0].plan.name }
      : fallback.has(c.id)
        ? { name: fallback.get(c.id)! }
        : null,
  }))

  return (
    <ClientsClient
      clients={rows}
      plans={plans}
      filters={{ search: sp.search }}
      openUsersForId={sp.users === "1" && Number.isInteger(onlyId) && onlyId > 0 ? onlyId : undefined}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      total={total}
    />
  )
}
