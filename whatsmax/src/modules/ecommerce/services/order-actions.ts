import type { EcommerceOrder, EcommerceStore } from "@prisma/client"
import { prisma } from "@/lib/db"
import { upsertContact } from "@/modules/shared/services/contact-service"
import { clientForStore } from "./clients/factory"
import { stripEmpty } from "./contact-fields"
import { normalize } from "./normalizer"
import { upsertOrder } from "./persistence"
import { enrichContact } from "./enrichment"

/**
 * Order actions — TS port of OrderController::refresh / ::fulfill. Re-pull a
 * single order from the platform, or push a fulfillment (with tracking) back to
 * the platform and reflect it locally only on success.
 */

/** Refresh re-pull uses the platform's "created" topic to re-map fields. */
const REFRESH_TOPIC: Record<string, string> = {
  shopify: "orders/create",
  woocommerce: "order.created",
  bigcommerce: "order.placed",
}

export interface ActionResult {
  ok: boolean
  message: string
}

export async function refreshOrder(order: EcommerceOrder, store: EcommerceStore): Promise<ActionResult> {
  let raw
  try {
    raw = await clientForStore(store).fetchOrder(order.external_order_id)
  } catch (e) {
    return { ok: false, message: `Refresh failed: ${(e as Error).message}` }
  }
  if (!raw) return { ok: false, message: "Order no longer found at the store." }

  const event = normalize(store.platform, REFRESH_TOPIC[store.platform] ?? "order.created", raw, store.name ?? "")
  if (!event || !event.order) {
    return { ok: false, message: "Could not parse the order from the store." }
  }

  let contactId: number | null = order.contact_id
  if (event.contact.email || event.contact.phone_e164) {
    // Nulls stripped so a refresh never blanks an existing contact field
    // (array_filter in OrderController::refresh).
    const contact = await upsertContact(
      store.workspace_id,
      stripEmpty({
        phone_e164: event.contact.phone_e164,
        email: event.contact.email,
        source: store.platform,
      })
    )
    contactId = contact.id
  }

  await upsertOrder(store, event.order, contactId)
  if (contactId != null) await enrichContact(contactId, store)

  return { ok: true, message: `Order refreshed from ${store.name}.` }
}

export async function fulfillOrder(
  order: EcommerceOrder,
  store: EcommerceStore,
  trackingNumber: string | null,
  trackingUrl: string | null
): Promise<ActionResult> {
  let result: ActionResult
  try {
    result = await clientForStore(store).fulfillOrder(order.external_order_id, trackingNumber, trackingUrl)
  } catch (e) {
    return { ok: false, message: `Fulfillment failed: ${(e as Error).message}` }
  }

  // Only reflect locally if the store accepted the change.
  if (!result.ok) {
    return { ok: false, message: `The store rejected the fulfillment: ${result.message}` }
  }

  await prisma.ecommerceOrder.update({
    where: { id: order.id },
    data: {
      fulfillment_status: "fulfilled",
      tracking_number: trackingNumber ?? order.tracking_number,
      tracking_url: trackingUrl ?? order.tracking_url,
    },
  })

  return { ok: true, message: `Order marked as fulfilled at ${store.name}.` }
}
