import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { maskName, maskEmail } from "@/lib/demo"
import { buildOrderWhere } from "@/modules/ecommerce/services/order-filters"

const querySchema = z.object({
  store_id: z.coerce.number().int().optional(),
  fulfillment: z.string().optional(),
  financial: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

const PER_PAGE = 25

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const page = Math.max(1, q.page ?? 1)

  // Search matches the order number OR the customer's email / phone.
  const where = await buildOrderWhere(workspaceId, q)

  const [total, rows] = await Promise.all([
    prisma.ecommerceOrder.count({ where }),
    prisma.ecommerceOrder.findMany({
      where,
      orderBy: { placed_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
  ])

  const contactIds = [...new Set(rows.map((o) => o.contact_id).filter((v): v is number => v != null))]
  const contacts = contactIds.length
    ? await prisma.contact.findMany({
        where: { id: { in: contactIds } },
        select: { id: true, uuid: true, first_name: true, last_name: true, email: true },
      })
    : []
  const contactMap = new Map(contacts.map((c) => [c.id, c]))

  const data = rows.map((o) => {
    const c = o.contact_id != null ? contactMap.get(o.contact_id) : undefined
    const rawName = [c?.first_name, c?.last_name].filter(Boolean).join(" ") || c?.email || ""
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
      contact: c
        ? { uuid: c.uuid, name: maskName(rawName), email: maskEmail(c.email) }
        : null,
    }
  })

  return ok({ data, total, page, perPage: PER_PAGE, lastPage: Math.max(1, Math.ceil(total / PER_PAGE)) })
})
