import crypto from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { QUEUES, dispatch } from "@/lib/queue"
import { env } from "@/lib/env"
import { randomToken } from "@/lib/crypto"
import { describeBlockedUrl } from "@/lib/ssrf-guard"

/**
 * Outbound webhook delivery — port of App\Jobs\DispatchWebhookJob.
 * One WebhookDelivery row is written per attempt (mirroring Laravel, where
 * each queue retry re-runs handle() and creates a fresh row). Failed attempts
 * schedule the next try themselves by re-enqueueing on the `webhooks` queue
 * with a delay, so callers should enqueue `deliver` jobs with attempts: 1.
 */

const BACKOFF_SECONDS = [60, 300, 3600, 86400, 86400] // 1m, 5m, 1h, 1d, 1d
const MAX_ATTEMPTS = 5
const TIMEOUT_MS = 10_000

/**
 * The events the platform delivers to tenant endpoints — exactly the three
 * wired in App\Listeners\DispatchOutboundWebhookListener. Every other domain
 * event on the bus (`order.*`, `lead.*`, `cart.abandoned`, `subscription.*`,
 * `user.*`, `campaign.sent`, …) is internal and is never delivered.
 * Keep in sync with WEBHOOK_EVENTS in `@/modules/developer/constants`.
 */
export const DELIVERABLE_WEBHOOK_EVENTS = [
  "contact.created",
  "message.received",
  "campaign.completed",
] as const

export const WEBHOOK_TEST_EVENT = "test.ping"

export function isDeliverableWebhookEvent(event: string): boolean {
  return (DELIVERABLE_WEBHOOK_EVENTS as readonly string[]).includes(event)
}

/** WebhookEndpoint::generateSecret(): `whsec_` + 48 random characters. */
export function generateWebhookSecret(): string {
  let chars = ""
  // Str::random() is alphanumeric — drop base64url's `-` / `_`.
  while (chars.length < 48) chars += randomToken(48).replace(/[^A-Za-z0-9]/g, "")
  return "whsec_" + chars.slice(0, 48)
}

/** Carbon `toIso8601String()` — second precision, numeric UTC offset. */
function iso8601(d: Date | null | undefined): string | null {
  return d ? d.toISOString().replace(/\.\d{3}Z$/, "+00:00") : null
}

function intFrom(...candidates: unknown[]): number | null {
  for (const c of candidates) {
    const n = Number(c)
    if (c !== null && c !== undefined && c !== "" && Number.isInteger(n) && n > 0) return n
  }
  return null
}

/**
 * Map an internal domain-event payload to the public webhook payload, nested
 * exactly like DispatchOutboundWebhookListener. Emitters keep their flat
 * internal shape (the automation engine depends on it); the entity is re-read
 * here, workspace-scoped, so a webhook can never carry another tenant's row.
 *
 * Returns null when the event is not a public webhook event or the entity
 * cannot be resolved — in both cases nothing is delivered.
 */
export async function buildWebhookPayload(
  event: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  if (!isDeliverableWebhookEvent(event)) return null
  const workspaceId = intFrom(payload.workspace_id, payload.workspaceId)
  if (!workspaceId) return null
  const nested = (key: string) =>
    payload[key] && typeof payload[key] === "object"
      ? (payload[key] as Record<string, unknown>).id
      : undefined

  if (event === "contact.created") {
    const id = intFrom(payload.contact_id, nested("contact"), payload.id)
    if (!id) return null
    const contact = await prisma.contact.findFirst({
      where: { id, workspace_id: workspaceId },
      select: { id: true, phone_e164: true, email: true, first_name: true, last_name: true },
    })
    if (!contact) return null
    return {
      event,
      contact: {
        id: contact.id,
        phone_e164: contact.phone_e164,
        email: contact.email,
        first_name: contact.first_name,
        last_name: contact.last_name,
      },
    }
  }

  if (event === "message.received") {
    const id = intFrom(payload.message_id, nested("message"))
    if (!id) return null
    const message = await prisma.message.findFirst({
      where: { id, conversation: { workspace_id: workspaceId } },
      select: {
        id: true,
        conversation_id: true,
        direction: true,
        channel: true,
        body: true,
        sent_at: true,
      },
    })
    if (!message) return null
    return {
      event,
      message: {
        id: message.id,
        conversation_id: message.conversation_id,
        direction: message.direction,
        channel: message.channel,
        body: message.body,
        sent_at: iso8601(message.sent_at),
      },
    }
  }

  // campaign.completed
  const id = intFrom(payload.campaign_id, nested("campaign"), payload.id)
  if (!id) return null
  const campaign = await prisma.campaign.findFirst({
    where: { id, workspace_id: workspaceId },
    select: { id: true, name: true, channel: true, status: true, totals_json: true },
  })
  if (!campaign) return null
  return {
    event,
    campaign: {
      id: campaign.id,
      name: campaign.name,
      channel: campaign.channel,
      status: campaign.status,
      totals: campaign.totals_json ?? [],
    },
  }
}

/**
 * Queue a `test.ping` to one endpoint — WebhookDispatchService::dispatchToEndpoint
 * as used by WebhookEndpointController@testDelivery.
 */
export async function sendTestWebhook(endpointId: number): Promise<void> {
  await dispatch(
    QUEUES.webhooks,
    "deliver",
    {
      endpointId,
      event: WEBHOOK_TEST_EVENT,
      payload: { message: `This is a test webhook delivery from ${env.appName}` },
    },
    { attempts: 1 }
  )
}

/**
 * Stripe-style signature, matching WebhookEndpoint::signature():
 * `t={unix_seconds},v1={hmac_sha256("{t}.{body}", secret)}`.
 */
export function webhookSignature(
  secret: string,
  payloadJson: string,
  timestamp = Math.floor(Date.now() / 1000)
): string {
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${payloadJson}`)
    .digest("hex")
  return `t=${timestamp},v1=${digest}`
}

export async function deliverWebhook(
  endpointId: number,
  event: string,
  payload: Record<string, unknown>,
  attempt = 1
): Promise<void> {
  const endpoint = await prisma.webhookEndpoint.findUnique({
    where: { id: endpointId },
  })
  if (!endpoint || !endpoint.enabled) return
  // Defence in depth: only public webhook events ever leave the platform.
  if (!isDeliverableWebhookEvent(event) && event !== WEBHOOK_TEST_EVENT) return

  const body = JSON.stringify({
    ...payload,
    event,
    timestamp: iso8601(new Date()),
  })
  const signature = webhookSignature(endpoint.secret, body)

  const delivery = await prisma.webhookDelivery.create({
    data: {
      webhook_endpoint_id: endpoint.id,
      event,
      payload: payload as Prisma.InputJsonValue,
      attempts: attempt,
    },
  })

  let responseStatus: number | null = null
  let responseBody: string | null = null
  let succeeded = false

  // The endpoint URL belongs to a tenant, so it must not resolve into the
  // operator's own network. Checked per attempt: DNS can change between the
  // moment the endpoint was saved and the moment we deliver.
  const blockedReason = await describeBlockedUrl(endpoint.url)
  if (blockedReason) {
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        response_status: null,
        response_body: `Blocked: ${blockedReason}`,
        delivered_at: null,
        attempts: attempt,
        next_retry_at: null, // not retried: a private address will not become public
      },
    })
    return
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Event": event,
          "X-Webhook-Signature": signature,
          "User-Agent": `${env.appName} Webhooks/1.0`,
        },
        body,
        signal: controller.signal,
      })
      responseStatus = res.status
      responseBody = (await res.text()).slice(0, 2000)
      succeeded = res.ok
    } finally {
      clearTimeout(timer)
    }
  } catch (err) {
    console.warn("[webhooks] delivery failed:", {
      endpoint_id: endpoint.id,
      error: (err as Error).message,
    })
  }

  const retrySeconds =
    BACKOFF_SECONDS[attempt - 1] ?? BACKOFF_SECONDS[BACKOFF_SECONDS.length - 1]
  const nextRetryAt =
    !succeeded && attempt < MAX_ATTEMPTS
      ? new Date(Date.now() + retrySeconds * 1000)
      : null

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      response_status: responseStatus,
      response_body: responseBody,
      delivered_at: succeeded ? new Date() : null,
      attempts: attempt,
      next_retry_at: nextRetryAt,
    },
  })

  if (nextRetryAt) {
    await dispatch(
      QUEUES.webhooks,
      "deliver",
      { endpointId, event, payload, attempt: attempt + 1 },
      { delay: retrySeconds * 1000, attempts: 1 }
    )
  }
}
