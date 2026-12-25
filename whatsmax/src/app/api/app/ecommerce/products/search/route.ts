import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { productSearchSchema } from "@/modules/ecommerce/schemas"

/**
 * Lightweight product search for the Inbox "share product" picker (JSON).
 * TS port of ProductController::search.
 */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { q } = parseQuery(req, productSearchSchema)
  const term = (q ?? "").trim()

  const where: Prisma.EcommerceProductWhereInput = { workspace_id: workspaceId }
  if (term !== "") {
    where.OR = [{ name: { contains: term } }, { sku: { contains: term } }]
  }

  const products = await prisma.ecommerceProduct.findMany({
    where,
    orderBy: { name: "asc" },
    take: 20,
    include: { store: { select: { external_meta: true } } },
  })

  return ok(
    products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      price: p.price.toString(),
      currency: (p.store?.external_meta as Record<string, unknown> | null)?.currency ?? null,
      inventory_quantity: p.inventory_quantity,
      status: p.status,
      image_url: p.image_url,
      platform: p.platform,
    }))
  )
})
