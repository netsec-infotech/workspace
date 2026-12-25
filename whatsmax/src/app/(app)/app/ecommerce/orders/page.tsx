import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { demoName, demoEmail } from "@/lib/demo"
import { buildOrderWhere } from "@/modules/ecommerce/services/order-filters"
import { OrdersClient, type OrderRow, type StoreOption } from "@/components/ecommerce/orders-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ecommerce.orders") }
}

const PER_PAGE = 25

export default async function EcommerceOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    store_id?: string
    fulfillment?: string
    financial?: string
    search?: string
    page?: string
  }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1

  if (!workspaceId) {
    return (
      <OrdersClient
        orders={[]}
        total={0}
        page={1}
        perPage={PER_PAGE}
        lastPage={1}
        stores={[]}
        stats={{ total: 0, revenue: 0, fulfilled: 0, unfulfilled: 0 }}
        filters={{}}
      />
    )
  }

  // store / fulfillment / financial filters + search over order # and the
  // customer's email / phone (OrderController@index).
  const where = await buildOrderWhere(workspaceId, {
    store_id: sp.store_id,
    fulfillment: sp.fulfillment,
    financial: sp.financial,
    search: sp.search,
  })

  const [total, rows, stores, revenueAgg, fulfilledCount] = await Promise.all([
    prisma.ecommerceOrder.count({ where }),
    prisma.ecommerceOrder.findMany({
      where,
      orderBy: { placed_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.ecommerceStore.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true, name: true },
      orderBy: { created_at: "asc" },
    }),
    prisma.ecommerceOrder.aggregate({ where, _sum: { total: true } }),
    prisma.ecommerceOrder.count({ where: { ...where, fulfillment_status: "fulfilled" } }),
  ])

  const contactIds = [...new Set(rows.map((o) => o.contact_id).filter((v): v is number => v != null))]
  const contacts = contactIds.length
    ? await prisma.contact.findMany({
        where: { id: { in: contactIds } },
        select: { id: true, uuid: true, first_name: true, last_name: true, email: true },
      })
    : []
  const contactMap = new Map(contacts.map((c) => [c.id, c]))

  const orders: OrderRow[] = rows.map((o) => {
    const c = o.contact_id != null ? contactMap.get(o.contact_id) : undefined
    const rawName = c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email || "" : ""
    return {
      id: o.id,
      number: o.number,
      platform: o.platform,
      status: o.status,
      financial_status: o.financial_status,
      fulfillment_status: o.fulfillment_status,
      currency: o.currency,
      total: o.total.toString(),
      placed_at: o.placed_at?.toISOString() ?? null,
      contact: c ? { uuid: c.uuid, name: demoName(rawName), email: demoEmail(c.email) } : null,
    }
  })

  const revenue = Number(revenueAgg._sum.total ?? 0)
  const stats = {
    total,
    revenue: Math.round(revenue * 100) / 100,
    fulfilled: fulfilledCount,
    unfulfilled: total - fulfilledCount,
  }

  const storeOptions: StoreOption[] = stores.map((s) => ({ id: s.id, name: s.name }))

  return (
    <OrdersClient
      orders={orders}
      total={total}
      page={page}
      perPage={PER_PAGE}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      stores={storeOptions}
      stats={stats}
      filters={{ store_id: sp.store_id, fulfillment: sp.fulfillment, financial: sp.financial, search: sp.search }}
    />
  )
}
