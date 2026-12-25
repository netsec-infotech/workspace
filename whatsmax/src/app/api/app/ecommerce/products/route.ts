import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"

const LOW_STOCK_THRESHOLD = 5
const PER_PAGE = 30

const querySchema = z.object({
  store_id: z.coerce.number().int().optional(),
  search: z.string().optional(),
  low_stock: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const page = Math.max(1, q.page ?? 1)

  const where: Prisma.EcommerceProductWhereInput = { workspace_id: workspaceId }
  if (q.store_id) where.store_id = q.store_id
  if (q.search) {
    where.OR = [
      { name: { contains: q.search } },
      { sku: { contains: q.search } },
    ]
  }
  if (q.low_stock) {
    where.inventory_quantity = { not: null, lte: LOW_STOCK_THRESHOLD }
  }

  const [total, rows] = await Promise.all([
    prisma.ecommerceProduct.count({ where }),
    prisma.ecommerceProduct.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
  ])

  const data = rows.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    price: p.price.toString(),
    inventory_quantity: p.inventory_quantity,
    status: p.status,
    image_url: p.image_url,
    platform: p.platform,
  }))

  return ok({
    data,
    total,
    page,
    perPage: PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / PER_PAGE)),
    lowStockThreshold: LOW_STOCK_THRESHOLD,
  })
})
