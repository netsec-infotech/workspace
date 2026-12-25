import type { Prisma } from "@prisma/client"
import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { PaymentsClient, type PaymentRow } from "@/components/admin/billing/payments-client"

export const metadata = { title: "Payments" }

const PER_PAGE = 20

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; gateway?: string; page?: string }>
}) {
  await requirePermissionPage("view_payment_gateways")
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1

  const where: Prisma.PaymentTransactionWhereInput = {}
  if (sp.status) where.status = sp.status
  if (sp.gateway) where.gateway = sp.gateway

  const [total, payments] = await Promise.all([
    prisma.paymentTransaction.count({ where }),
    prisma.paymentTransaction.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        subscription: { include: { plan: { select: { name: true } } } },
      },
      orderBy: { created_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
  ])

  const rows: PaymentRow[] = payments.map((t) => ({
    id: t.id,
    user: t.user,
    gateway: t.gateway,
    amount_cents: t.amount_cents,
    currency_code: t.currency_code,
    status: t.status,
    invoice_path: t.invoice_path,
    refunded_at: t.refunded_at?.toISOString() ?? null,
    refunded_cents: t.refunded_cents,
    plan: t.subscription?.plan ? { name: t.subscription.plan.name } : null,
    created_at: t.created_at.toISOString(),
  }))

  return (
    <PaymentsClient
      payments={rows}
      total={total}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      filters={{ status: sp.status, gateway: sp.gateway }}
    />
  )
}
