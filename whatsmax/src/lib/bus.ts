import { prisma } from "@/lib/db"
import { QUEUES, dispatch } from "@/lib/queue"
import { buildWebhookPayload, isDeliverableWebhookEvent } from "@/lib/webhook-delivery"

/**
 * Domain event bus — the Next.js equivalent of the Laravel event→listener
 * wiring in AppServiceProvider (DispatchOutboundWebhookListener +
 * AutomationTriggerListener). Emitting an event:
 *
 *  1. fans it out to the user's enabled outbound webhook endpoints (a
 *     `deliver` job per endpoint on the `webhooks` queue), and
 *  2. when the event is an automation trigger, enqueues a `trigger` job on
 *     the `automation` queue for the automation worker.
 *
 * Never throws: emitting an event must not break the request that raised it.
 */

/** Events matched against Automation.trigger_type (see AutomationTriggerListener). */
const AUTOMATION_TRIGGER_EVENTS = new Set([
  "message.received",
  "contact.created",
  "order.placed",
  "order.fulfilled",
  "order.cancelled",
  "cart.abandoned",
  "customer.created",
  "campaign.sent",
  "form.submitted",
  "lead.stage_changed",
  "lead.qualified",
  "lead.won",
  "lead.lost",
  "automation.webhook",
])

/** Mirrors WebhookEndpoint::listensTo(): empty list = subscribed to all. */
function endpointListensTo(events: unknown, event: string): boolean {
  if (!Array.isArray(events) || events.length === 0) return true
  return events.includes(event) || events.includes("*")
}

function workspaceIdFrom(payload: Record<string, unknown>): number | null {
  const raw = payload.workspace_id ?? payload.workspaceId
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

async function fanOutWebhooks(
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  // Laravel resolves the addressable user from the workspace of the entity
  // (User::where('workspace_id', ...)->first()) and WebhookDispatchService is
  // always user-scoped. An event with no workspace (user.registered,
  // user.email_verified, …) therefore has no addressable tenant and is never
  // delivered — fanning it out unscoped would hand one tenant's data to every
  // other tenant's endpoints.
  const workspaceId = workspaceIdFrom(payload)
  if (!workspaceId) return

  // Only the public webhook catalogue leaves the platform (Laravel wires just
  // contact.created / message.received / campaign.completed to
  // DispatchOutboundWebhookListener); every other bus event is internal.
  if (!isDeliverableWebhookEvent(event)) return

  const user = await prisma.user.findFirst({
    where: { workspace_id: workspaceId },
    orderBy: { id: "asc" },
    select: { id: true },
  })
  let userId = user?.id ?? null
  if (!userId) {
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { owner_id: true },
    })
    userId = workspace?.owner_id ?? null
  }
  if (!userId) return

  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { enabled: true, user_id: userId },
    select: { id: true, events: true },
  })

  const matching = endpoints.filter((e) => endpointListensTo(e.events, event))
  if (!matching.length) return

  // Internal (flat) payload → public nested payload, as the Laravel listener builds it.
  const publicPayload = await buildWebhookPayload(event, payload)
  if (!publicPayload) return

  await Promise.all(
    matching.map((e) =>
      dispatch(
        QUEUES.webhooks,
        "deliver",
        { endpointId: e.id, event, payload: publicPayload },
        // Retries are managed by deliverWebhook itself (backoff re-enqueue).
        { attempts: 1 }
      )
    )
  )
}

export async function emitDomainEvent(
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    await fanOutWebhooks(event, payload)
  } catch (err) {
    console.error(`[bus] webhook fan-out failed for "${event}":`, err)
  }

  try {
    if (AUTOMATION_TRIGGER_EVENTS.has(event)) {
      await dispatch(QUEUES.automation, "trigger", { event, payload })
    }
  } catch (err) {
    console.error(`[bus] automation trigger enqueue failed for "${event}":`, err)
  }
}
