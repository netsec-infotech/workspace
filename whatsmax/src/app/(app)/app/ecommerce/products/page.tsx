import type { Prisma } from "@prisma/client"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { ProductsClient, type ProductRow, type StoreOption } from "@/components/ecommerce/products-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ecommerce.products") }
}

const PER_PAGE = 30
const LOW_STOCK_THRESHOLD = 5

export default async function EcommerceProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ store_id?: string; search?: string; low_stock?: string; page?: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1
  const lowStock = sp.low_stock === "1" || sp.low_stock === "true"

  if (!workspaceId) {
    return (
      <ProductsClient
        products={[]}
        total={0}
        page={1}
        perPage={PER_PAGE}
        lastPage={1}
        stores={[]}
        stats={{ total: 0, low_stock: 0, out_of_stock: 0 }}
        lowStockThreshold={LOW_STOCK_THRESHOLD}
        filters={{}}
      />
    )
  }

  const where: Prisma.EcommerceProductWhereInput = { workspace_id: workspaceId }
  if (sp.store_id) where.store_id = Number(sp.store_id)
  if (sp.search) {
    where.OR = [{ name: { contains: sp.search } }, { sku: { contains: sp.search } }]
  }
  if (lowStock) {
    where.inventory_quantity = { not: null, lte: LOW_STOCK_THRESHOLD }
  }

  const [total, rows, stores, lowStockCount, outOfStockCount] = await Promise.all([
    prisma.ecommerceProduct.count({ where }),
    prisma.ecommerceProduct.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.ecommerceStore.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true, name: true },
      orderBy: { created_at: "asc" },
    }),
    prisma.ecommerceProduct.count({
      where: { workspace_id: workspaceId, inventory_quantity: { not: null, lte: LOW_STOCK_THRESHOLD } },
    }),
    prisma.ecommerceProduct.count({
      where: { workspace_id: workspaceId, inventory_quantity: { not: null, lte: 0 } },
    }),
  ])

  const products: ProductRow[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    price: p.price.toString(),
    inventory_quantity: p.inventory_quantity,
    status: p.status,
    image_url: p.image_url,
    platform: p.platform,
  }))

  const storeOptions: StoreOption[] = stores.map((s) => ({ id: s.id, name: s.name }))

  return (
    <ProductsClient
      products={products}
      total={total}
      page={page}
      perPage={PER_PAGE}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      stores={storeOptions}
      stats={{ total, low_stock: lowStockCount, out_of_stock: outOfStockCount }}
      lowStockThreshold={LOW_STOCK_THRESHOLD}
      filters={{ store_id: sp.store_id, search: sp.search, low_stock: lowStock }}
    />
  )
}
