import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { CanonicalCart, CanonicalOrder, CanonicalProduct } from "./normalizer"

/**
 * Canonical → DB upsert helpers shared by the sync jobs and the webhook
 * processor. Null fields are dropped so an update (e.g. a status change) never
 * wipes locally-set tracking/fulfillment the source didn't provide (the one
 * exception is the full product sync — see upsertProduct).
 */

interface StoreRef {
  id: number
  workspace_id: number
}

function dropNull<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined) out[k] = v
  }
  return out
}

/** Upsert an order keyed by (store_id, external_order_id). */
export async function upsertOrder(
  store: StoreRef,
  order: CanonicalOrder,
  contactId: number | null
) {
  const base = dropNull({
    platform: order.platform,
    number: order.number,
    status: order.status,
    financial_status: order.financial_status,
    fulfillment_status: order.fulfillment_status,
    currency: order.currency,
    total: order.total,
    tracking_url: order.tracking_url,
    tracking_number: order.tracking_number,
    placed_at: order.placed_at,
  })
  base.line_items = (order.line_items ?? []) as unknown as Prisma.InputJsonValue
  if (order.raw != null) base.raw = order.raw as Prisma.InputJsonValue
  if (contactId != null) base.contact_id = contactId

  return prisma.ecommerceOrder.upsert({
    where: { store_id_external_order_id: { store_id: store.id, external_order_id: order.external_order_id } },
    create: {
      workspace_id: store.workspace_id,
      store_id: store.id,
      external_order_id: order.external_order_id,
      ...base,
    } as Prisma.EcommerceOrderUncheckedCreateInput,
    update: base as Prisma.EcommerceOrderUncheckedUpdateInput,
  })
}

/**
 * Upsert a product keyed by (store_id, external_id). Every upsert stamps
 * `last_seen_at`, which is what the end-of-sync prune keys on.
 *
 *  - `mode: "sync"` (full catalog sync) writes the mapped row as-is, nulls
 *    included, so inventory that became "untracked" clears — mirrors
 *    SyncStoreProductsJob's updateOrCreate(array_merge($product, …)).
 *  - `mode: "webhook"` (default) drops null fields so a delivery can't wipe a
 *    value the sync established and this payload simply doesn't carry — mirrors
 *    ProcessEcommerceWebhookJob::upsertProduct.
 */
export async function upsertProduct(
  store: StoreRef,
  product: CanonicalProduct,
  opts: { mode?: "sync" | "webhook"; seenAt?: Date } = {}
) {
  const fields = {
    platform: product.platform,
    name: product.name,
    sku: product.sku,
    price: product.price,
    inventory_quantity: product.inventory_quantity,
    status: product.status,
    image_url: product.image_url,
  }
  const base: Record<string, unknown> = opts.mode === "sync" ? { ...fields } : dropNull(fields)
  if (product.raw != null) base.raw = product.raw as Prisma.InputJsonValue
  base.last_seen_at = opts.seenAt ?? new Date()

  return prisma.ecommerceProduct.upsert({
    where: { store_id_external_id: { store_id: store.id, external_id: product.external_id } },
    create: {
      workspace_id: store.workspace_id,
      store_id: store.id,
      external_id: product.external_id,
      ...base,
      name: product.name ?? "",
    } as Prisma.EcommerceProductUncheckedCreateInput,
    update: base as Prisma.EcommerceProductUncheckedUpdateInput,
  })
}

/**
 * Drop rows the store stopped returning — products deleted or unpublished since
 * the previous run. Skipped when the run imported nothing, so an empty-but-200
 * response (revoked key, WAF interference) can't wipe a healthy catalog.
 * Mirrors SyncStoreProductsJob::prune.
 */
export async function pruneProducts(storeId: number, runStartedAt: Date, seen: number): Promise<number> {
  if (seen === 0) return 0

  const { count } = await prisma.ecommerceProduct.deleteMany({
    where: {
      store_id: storeId,
      OR: [{ last_seen_at: null }, { last_seen_at: { lt: runStartedAt } }],
    },
  })
  return count
}

/** Upsert a cart keyed by (store_id, external_id). */
export async function upsertCart(
  store: StoreRef,
  cart: CanonicalCart,
  contactId: number | null
) {
  const base = dropNull({
    total: cart.total,
    currency: cart.currency,
    recovery_url: cart.recovery_url,
    abandoned_at: cart.abandoned_at,
  })
  base.line_items = (cart.line_items ?? []) as unknown as Prisma.InputJsonValue
  base.contact_id = contactId

  return prisma.ecommerceCart.upsert({
    where: { store_id_external_id: { store_id: store.id, external_id: cart.external_id } },
    create: {
      workspace_id: store.workspace_id,
      store_id: store.id,
      external_id: cart.external_id,
      ...base,
    } as Prisma.EcommerceCartUncheckedCreateInput,
    update: base as Prisma.EcommerceCartUncheckedUpdateInput,
  })
}
