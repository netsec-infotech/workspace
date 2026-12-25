import { prisma } from "@/lib/db"

/**
 * Inbound-webhook idempotency for the ecommerce endpoint — TS port of
 * app/Services/WebhookIdempotencyService.php.
 *
 * Insert-or-fail on the (provider, event_id) unique key. ONLY a unique-constraint
 * violation means "duplicate"; any other DB error fails OPEN (the event is
 * processed) so an outage never silently drops an order webhook.
 */

type InsertEvent = (provider: string, eventId: string) => Promise<unknown>
type DeleteEvent = (provider: string, eventId: string) => Promise<unknown>

const insertEvent: InsertEvent = (provider, eventId) =>
  prisma.inboundWebhookEvent.create({
    data: { provider, event_id: eventId, received_at: new Date() },
  })

const deleteEvent: DeleteEvent = (provider, eventId) =>
  prisma.inboundWebhookEvent.deleteMany({ where: { provider, event_id: eventId } })

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002"
}

/** Returns true the first time an event is seen (or when the DB can't tell). */
export async function isNewEvent(provider: string, eventId: string, insert: InsertEvent = insertEvent): Promise<boolean> {
  try {
    await insert(provider, eventId)
    return true
  } catch (e) {
    if (isUniqueViolation(e)) return false
    console.error("[ecommerce-webhook] idempotency DB error — processing anyway", {
      provider,
      event_id: eventId,
      error: (e as Error)?.message,
    })
    return true
  }
}

/**
 * Release a recorded event so the platform's retry is processed instead of being
 * deduped away — used when the job could not be queued after the event was
 * marked seen (WebhookIdempotencyService::release).
 */
export async function releaseEvent(provider: string, eventId: string, remove: DeleteEvent = deleteEvent): Promise<void> {
  try {
    await remove(provider, eventId)
  } catch {
    // best-effort
  }
}
