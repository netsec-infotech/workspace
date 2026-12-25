/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"
import { upsertContact } from "@/modules/shared/services/contact-service"
import { clientForStore } from "./clients/factory"
import { WooClient } from "./clients/woo"
import { stripEmpty } from "./contact-fields"
import { normalize, type CanonicalCart, type NormalizedEvent } from "./normalizer"
import { upsertCart, upsertOrder, upsertProduct } from "./persistence"
import { enrichContact, markAsCustomer } from "./enrichment"
import { dispatchCheckAbandonedCart } from "./jobs"

/**
 * Processes one inbound ecommerce webhook — TS port of
 * Jobs/ProcessEcommerceWebhookJob.php. Normalizes the payload, upserts the
 * order/cart/product, links the contact, and emits the canonical commerce
 * domain event (order.placed / order.fulfilled / order.cancelled /
 * cart.abandoned / customer.created) which the automation engine listens on.
 */

/** Minutes to wait before treating an unconverted checkout as abandoned. */
const ABANDONED_AFTER_MINUTES = 30

export async function processEcommerceWebhook(
  storeId: number,
  rawTopic: string,
  rawPayload: any
): Promise<void> {
  const store = await prisma.ecommerceStore.findUnique({ where: { id: storeId } })
  if (!store) return

  let topic = rawTopic
  let payload = rawPayload

  // BigCommerce webhooks are lightweight references — fetch the full resource
  // and resolve the canonical event before normalizing.
  if (store.platform === "bigcommerce") {
    const client = clientForStore(store)
    const hydrated = client.hydrateWebhook
      ? await client.hydrateWebhook(topic, (rawPayload?.data ?? {}) as any)
      : null
    if (hydrated === null) return
    topic = hydrated.event
    payload = hydrated.payload
  }

  // A Woo product.updated delivery for a variable product carries no stock on
  // the parent record. Hydrate its variations so the upsert lands the same
  // aggregate a full sync would, instead of blanking a known level.
  if (store.platform === "woocommerce" && topic === "product.updated" && payload?.type === "variable") {
    const client = clientForStore(store)
    if (client instanceof WooClient) {
      payload = await client.hydrateProduct(payload)
    }
  }

  const event = normalize(store.platform, topic, payload, store.name ?? "")
  if (!event || event.event_type === null) return

  // Product/inventory updates have no contact and drive no automations.
  if (event.product) {
    // Null fields are dropped + last_seen_at stamped (webhook mode).
    await upsertProduct(store, event.product, { mode: "webhook" })
    return
  }

  // Resolve the contact (needs at least an email or phone to be useful).
  const contactId = await resolveContact(store, event)

  if (event.cart) {
    await handleCart(store, contactId, event.cart)
    return
  }

  if (event.order) {
    await handleOrder(store, contactId, event)
    return
  }

  // customer.created (no order/cart payload)
  if (contactId != null && event.event_type === "customer.created") {
    await markAsCustomer(contactId, store, event.contact.external_id ?? null)
    await emitCommerceEvent(store.workspace_id, contactId, "customer.created", event.context)
  }
}

async function resolveContact(
  store: { workspace_id: number; platform: string },
  event: NormalizedEvent
): Promise<number | null> {
  const { email, phone_e164 } = event.contact
  if (!email && !phone_e164) return null

  // Never hand explicit nulls to the upsert — a phone-matched contact must keep
  // its email/name when this payload lacks them (array_filter in
  // ProcessEcommerceWebhookJob::resolveContact).
  const contact = await upsertContact(
    store.workspace_id,
    stripEmpty({
      phone_e164,
      email,
      first_name: event.contact.first_name,
      last_name: event.contact.last_name,
      source: store.platform,
    })
  )
  return contact.id
}

async function handleOrder(
  store: { id: number; workspace_id: number; platform: string },
  contactId: number | null,
  event: NormalizedEvent
): Promise<void> {
  const order = event.order!
  await upsertOrder(store, order, contactId)

  // An order arriving for a checkout means the cart was recovered — stop its trigger.
  if (contactId != null) {
    await prisma.ecommerceCart.updateMany({
      where: { store_id: store.id, contact_id: contactId, recovered_at: null },
      data: { recovered_at: new Date() },
    })
  }

  if (contactId == null) return

  await enrichContact(contactId, store)
  await emitCommerceEvent(store.workspace_id, contactId, event.event_type!, event.context)
}

async function handleCart(
  store: { id: number; workspace_id: number },
  contactId: number | null,
  cart: CanonicalCart
): Promise<void> {
  // Shopify/Woo carts fire at checkout creation (wait to see if abandoned);
  // BigCommerce fires when already abandoned (check almost immediately).
  const delayMinutes = cart.recovery_delay_minutes ?? ABANDONED_AFTER_MINUTES

  const saved = await upsertCart(store, cart, contactId)

  // Only schedule recovery once, and only when we have a contact to message.
  if (contactId != null && !saved.recovery_triggered_at && !saved.recovered_at) {
    await dispatchCheckAbandonedCart(saved.id, delayMinutes)
  }
}

/**
 * Emit a canonical commerce event. workspace_id is required so the bus can scope
 * outbound webhook endpoints; contact_id + context tokens drive automations.
 */
async function emitCommerceEvent(
  workspaceId: number,
  contactId: number,
  eventType: string,
  context: Record<string, string>
): Promise<void> {
  await emitDomainEvent(eventType, {
    workspace_id: workspaceId,
    contact_id: contactId,
    context,
    ...context,
  })
}
