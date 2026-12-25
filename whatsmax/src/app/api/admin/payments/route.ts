import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

const querySchema = z.object({
  status: z.string().optional(),
  gateway: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

const PER_PAGE = 20

export const GET = handler(async (req) => {
  await requirePermission("view_payment_gateways")

  const q = parseQuery(req, querySchema)
  const page = q.page ?? 1

  const where: Prisma.PaymentTransactionWhereInput = {}
  if (q.status) where.status = q.status
  if (q.gateway) where.gateway = q.gateway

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

  return ok({
    data: payments.map((t) => ({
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
    })),
    total,
    page,
    perPage: PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / PER_PAGE)),
  })
})
