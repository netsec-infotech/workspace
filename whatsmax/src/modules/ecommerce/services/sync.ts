/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from "@/lib/db"
import { trackUsage } from "@/lib/usage"
import { clientForStore } from "./clients/factory"
import { normalize, cleanPhone } from "./normalizer"
import { pruneProducts, upsertOrder, upsertProduct } from "./persistence"
import { runProductSyncPage } from "./product-sync"
import {
  enrichContact,
  markAsCustomer,
  remainingContactCapacity,
  upsertContactQuiet,
} from "./enrichment"
import { webhookUrlFor } from "./store-connector"
import { dispatchBackfillOrders, dispatchSyncCustomers, dispatchSyncProducts } from "./jobs"

/**
 * Store sync jobs — TS port of Jobs/{RegisterStoreWebhooks,SyncStoreProducts,
 * SyncStoreCustomers,BackfillStoreOrders}Job.php. Each processes one page per
 * invocation and re-dispatches the next page to stay within worker timeouts.
 */

async function loadStore(storeId: number) {
  return prisma.ecommerceStore.findUnique({ where: { id: storeId } })
}

// ── Register webhooks ────────────────────────────────────────────────────────

export async function registerStoreWebhooks(storeId: number): Promise<void> {
  const store = await loadStore(storeId)
  if (!store) return

  const callbackUrl = webhookUrlFor(store)
  const result = await clientForStore(store).registerWebhooks(callbackUrl)

  if (result.ok) {
    const meta = { ...((store.external_meta as Record<string, unknown> | null) ?? {}), webhooks_registered: true }
    await prisma.ecommerceStore.update({
      where: { id: store.id },
      data: { external_meta: meta as any },
    })
  } else {
    console.warn("[ecommerce] webhook.register_failed", { store: store.id, message: result.message })
  }
}

// ── Products ─────────────────────────────────────────────────────────────────

/**
 * One page per invocation, chaining the next page via re-dispatch. On the final
 * page, prunes products the store no longer returns and sets products_synced_at.
 * Mirrors SyncStoreProductsJob::handle.
 *
 * @param runStartedAt ISO timestamp set when chaining; marks rows touched by this run.
 * @param seenSoFar    Products upserted by earlier pages of this run.
 */
export async function syncStoreProducts(
  storeId: number,
  cursor: string | null = null,
  runStartedAt: string | null = null,
  seenSoFar = 0
): Promise<void> {
  const store = await loadStore(storeId)
  if (!store) return

  const client = clientForStore(store)
  const result = await runProductSyncPage(store.platform, cursor, runStartedAt, seenSoFar, {
    fetchProducts: (c) => client.fetchProducts(c),
    // Full sync overwrites with the mapped row (nulls included) + stamps last_seen_at.
    upsert: (product) => upsertProduct(store, product, { mode: "sync" }),
    dispatchNext: (next, startedAt, seen) => dispatchSyncProducts(store.id, next, startedAt, seen),
    prune: (startedAt, seen) => pruneProducts(store.id, startedAt, seen),
    markSynced: () =>
      prisma.ecommerceStore.update({ where: { id: store.id }, data: { products_synced_at: new Date() } }),
  })

  if (result.pruned > 0) console.info("[ecommerce] sync.products.pruned", { store: store.id, removed: result.pruned })
  if (result.completed) {
    console.info("[ecommerce] sync.products.completed", {
      store: store.id,
      platform: store.platform,
      products: result.seen,
    })
  }
}

// ── Customers ────────────────────────────────────────────────────────────────

export async function syncStoreCustomers(storeId: number, cursor: string | null = null): Promise<void> {
  const store = await loadStore(storeId)
  if (!store) return

  // Respect the plan's optional contact cap. null = unlimited.
  let remaining = await remainingContactCapacity(store.workspace_id)
  if (remaining !== null && remaining <= 0) {
    console.warn("[ecommerce] sync.contact_limit_reached", { store: store.id, workspace: store.workspace_id })
    await prisma.ecommerceStore.update({ where: { id: store.id }, data: { customers_synced_at: new Date() } })
    await dispatchBackfillOrders(store.id)
    return
  }

  const page = await clientForStore(store).fetchCustomers(cursor)
  let imported = 0

  for (const raw of page.customers) {
    if (remaining !== null && remaining <= 0) break

    const data = mapCustomer(store.platform, raw)
    if (!data.email && !data.phone_e164) continue

    const contact = await upsertContactQuiet(store.workspace_id, {
      phone_e164: data.phone_e164,
      email: data.email,
      first_name: data.first_name,
      last_name: data.last_name,
      source: store.platform,
    })
    if (!contact) continue

    await markAsCustomer(contact.id, store, data.external_id)
    imported++
    if (remaining !== null) remaining--
  }

  if (imported > 0) {
    await trackUsage(store.workspace_id, "contacts", imported)
  }

  const capReached = remaining !== null && remaining <= 0
  if (!capReached && page.next !== null && page.next !== cursor) {
    await dispatchSyncCustomers(store.id, page.next)
    return
  }

  await prisma.ecommerceStore.update({ where: { id: store.id }, data: { customers_synced_at: new Date() } })
  await dispatchBackfillOrders(store.id)
}

interface MappedCustomer {
  external_id: string
  email: string | null
  phone_e164: string | null
  first_name: string | null
  last_name: string | null
}

function mapCustomer(platform: string, c: any): MappedCustomer {
  if (platform === "woocommerce") {
    const billing = c.billing ?? {}
    return {
      external_id: String(c.id ?? ""),
      email: c.email ?? billing.email ?? null,
      phone_e164: cleanPhone(billing.phone),
      first_name: c.first_name ?? billing.first_name ?? null,
      last_name: c.last_name ?? billing.last_name ?? null,
    }
  }

  // Shopify & BigCommerce v3 customers share a flat {id,email,first_name,last_name,phone} shape.
  return {
    external_id: String(c.id ?? ""),
    email: c.email ?? null,
    phone_e164: cleanPhone(c.phone),
    first_name: c.first_name ?? null,
    last_name: c.last_name ?? null,
  }
}

// ── Order backfill ───────────────────────────────────────────────────────────

/**
 * Import historical orders so order context + enrichment metrics are populated
 * immediately after connecting. Does NOT fire automations.
 */
export async function backfillStoreOrders(storeId: number, cursor: string | null = null): Promise<void> {
  const store = await loadStore(storeId)
  if (!store) return

  // Orders are always imported; only new-contact creation is gated by the cap.
  const remaining = await remainingContactCapacity(store.workspace_id)
  const canCreateContacts = (remaining ?? Number.MAX_SAFE_INTEGER) > 0

  const topic = store.platform === "shopify" ? "orders/create" : "order.created"
  const page = await clientForStore(store).fetchOrders(cursor)

  const touched = new Set<number>()

  for (const raw of page.orders) {
    const event = normalize(store.platform, topic, raw, store.name ?? "")
    if (!event || !event.order) continue

    let contactId: number | null = null
    if (canCreateContacts && (event.contact.email || event.contact.phone_e164)) {
      const contact = await upsertContactQuiet(store.workspace_id, {
        phone_e164: event.contact.phone_e164,
        email: event.contact.email,
        first_name: event.contact.first_name,
        last_name: event.contact.last_name,
        source: store.platform,
      })
      contactId = contact?.id ?? null
    }

    await upsertOrder(store, event.order, contactId)
    if (contactId != null) touched.add(contactId)
  }

  for (const contactId of touched) {
    await enrichContact(contactId, store)
  }

  if (page.next !== null && page.next !== cursor) {
    await dispatchBackfillOrders(store.id, page.next)
    return
  }

  await prisma.ecommerceStore.update({ where: { id: store.id }, data: { orders_synced_at: new Date() } })
}
