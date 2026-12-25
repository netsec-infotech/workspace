/**
 * SMS delivery-status webhook processing — port of SmsStatusWebhookController.
 *
 * Providers share one handler; the {provider} segment selects the field parsing
 * and status mapping. Statuses are applied to campaign_recipients with a
 * priority ladder so a late "sent" can never downgrade a "delivered".
 *
 * Signature / token verification lives in sms-webhook-verify.ts and runs in the
 * route before this handler (Twilio HMAC-SHA1, Vonage MD5 sig, MessageBird
 * HMAC-SHA256, per-provider shared-secret tokens) — a no-op until the matching
 * secret is configured, exactly like SmsStatusWebhookController.
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

type Params = Record<string, unknown>

/** Read a possibly dot-pathed key from a nested params object. */
function pick(params: Params, path: string): unknown {
  if (path in params) return params[path]
  let cur: unknown = params
  for (const seg of path.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined
    cur = (cur as Params)[seg]
  }
  return cur
}

function str(v: unknown): string {
  return v == null ? "" : String(v)
}

const contains = (haystack: string, needle: string) => haystack.toLowerCase().includes(needle)

function mapTwilio(s: string): string {
  switch (s) {
    case "sent":
    case "sending":
      return "sent"
    case "delivered":
      return "delivered"
    case "read":
      return "read"
    case "failed":
    case "undelivered":
      return "failed"
    default:
      return "queued"
  }
}

function mapNexmo(s: string): string {
  switch (s) {
    case "delivered":
      return "delivered"
    case "failed":
    case "expired":
    case "rejected":
    case "unknown":
    case "buffered":
      return "failed"
    case "accepted":
      return "sent"
    default:
      return "queued"
  }
}

function mapMessageBird(s: string): string {
  switch (s) {
    case "delivered":
      return "delivered"
    case "sent":
      return "sent"
    case "failed":
    case "delivery_failed":
      return "failed"
    default:
      return "queued"
  }
}

function mapPlivo(s: string): string {
  switch (s.toLowerCase()) {
    case "delivered":
      return "delivered"
    case "sent":
      return "sent"
    case "failed":
    case "undelivered":
    case "rejected":
      return "failed"
    default:
      return "queued"
  }
}

function mapTelnyx(s: string): string {
  switch (s.toLowerCase()) {
    case "delivered":
      return "delivered"
    case "sent":
    case "sending":
      return "sent"
    case "delivery_failed":
    case "sending_failed":
    case "expired":
      return "failed"
    default:
      return "queued"
  }
}

function mapInfobip(s: string): string {
  switch (s.toUpperCase()) {
    case "DELIVERED":
      return "delivered"
    case "PENDING":
      return "sent"
    case "UNDELIVERABLE":
    case "REJECTED":
    case "EXPIRED":
      return "failed"
    default:
      return "queued"
  }
}

function mapClickSend(s: string): string {
  const l = s.toLowerCase()
  if (contains(l, "delivered")) return "delivered"
  if (contains(l, "bounce") || contains(l, "undeliv") || contains(l, "fail") || contains(l, "reject"))
    return "failed"
  if (contains(l, "sent") || contains(l, "submit")) return "sent"
  return "queued"
}

function mapBd(s: string): string {
  const l = s.toLowerCase()
  if (contains(l, "delivrd") || contains(l, "delivered")) return "delivered"
  if (contains(l, "failed") || contains(l, "undeliv") || contains(l, "rejectd") || contains(l, "reject"))
    return "failed"
  if (contains(l, "sent") || contains(l, "accept") || contains(l, "submit")) return "sent"
  return "queued"
}

/** Extract [providerMessageId, mappedStatus] for a provider. */
function parse(provider: string, p: Params): [string, string | null] {
  switch (provider) {
    case "twilio":
      return [str(pick(p, "MessageSid")), mapTwilio(str(pick(p, "MessageStatus")))]
    case "nexmo":
      return [str(pick(p, "messageId")), mapNexmo(str(pick(p, "status")))]
    case "messagebird":
      return [str(pick(p, "id")), mapMessageBird(str(pick(p, "status")))]
    case "plivo":
      return [str(pick(p, "MessageUUID")), mapPlivo(str(pick(p, "Status")))]
    case "telnyx":
      return [str(pick(p, "data.payload.id")), mapTelnyx(str(pick(p, "data.payload.to.0.status")))]
    case "infobip":
      return [
        str(pick(p, "results.0.messageId")),
        mapInfobip(str(pick(p, "results.0.status.groupName"))),
      ]
    case "clicksend":
      return [str(pick(p, "message_id")), mapClickSend(str(pick(p, "status")))]
    case "smsbd":
      return [
        str(pick(p, "Message_ID") ?? pick(p, "msgid")),
        mapBd(str(pick(p, "Delivery_Status") ?? pick(p, "status"))),
      ]
    case "reve":
      return [
        str(pick(p, "message_id")),
        mapBd(str(pick(p, "status") ?? pick(p, "delivery_status"))),
      ]
    case "bulksmsbd":
      return [
        str(pick(p, "message_id")),
        mapBd(str(pick(p, "status") ?? pick(p, "delivery_status"))),
      ]
    case "sms_dot_bd":
      return [str(pick(p, "batch_id") ?? pick(p, "message_id")), mapBd(str(pick(p, "status")))]
    case "mimsms":
      return [
        str(pick(p, "message_id")),
        mapBd(str(pick(p, "status") ?? pick(p, "delivery_status"))),
      ]
    case "fast2sms":
      return [str(pick(p, "request_id")), mapBd(str(pick(p, "status")))]
    default:
      return ["", null]
  }
}

const KNOWN_PROVIDERS = new Set([
  "twilio", "nexmo", "messagebird", "plivo", "telnyx", "infobip", "clicksend",
  "smsbd", "reve", "bulksmsbd", "sms_dot_bd", "mimsms", "fast2sms",
])

const PRIORITY: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 }

/** Returns true if this event was new (first time seen). */
async function markSeen(provider: string, eventId: string): Promise<boolean> {
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider: `sms_status_${provider}`, event_id: eventId, received_at: new Date() },
    })
    return true
  } catch {
    return false // unique conflict → already processed
  }
}

export function isKnownSmsProvider(provider: string): boolean {
  return KNOWN_PROVIDERS.has(provider)
}

/** Process an inbound SMS status callback. Returns "OK" (always 200 to the provider). */
export async function handleSmsStatusWebhook(provider: string, params: Params): Promise<void> {
  if (!KNOWN_PROVIDERS.has(provider)) return

  const [msgId, mapped] = parse(provider, params)
  if (!msgId || !mapped) return

  if (!(await markSeen(provider, `${msgId}_${mapped}`))) return

  const recipient = await prisma.campaignRecipient.findFirst({
    where: { provider_message_id: msgId },
  })
  if (!recipient) return

  // Never downgrade.
  const current = PRIORITY[recipient.status] ?? 0
  const next = PRIORITY[mapped] ?? 0
  if (next < current) return

  const now = new Date()
  const patch: Prisma.CampaignRecipientUpdateInput = {
    status: mapped as Prisma.CampaignRecipientUpdateInput["status"],
  }

  if (mapped === "sent" && !recipient.sent_at) patch.sent_at = now
  if (mapped === "delivered") {
    if (!recipient.sent_at) patch.sent_at = now
    if (!recipient.delivered_at) patch.delivered_at = now
  }
  if (mapped === "read") {
    if (!recipient.sent_at) patch.sent_at = now
    if (!recipient.delivered_at) patch.delivered_at = now
    if (!recipient.read_at) patch.read_at = now
  }
  if (mapped === "failed") {
    const err =
      pick(params, "ErrorMessage") ??
      pick(params, "error_message") ??
      pick(params, "errorCode") ??
      pick(params, "Reason") ??
      "failed"
    patch.failed_reason = str(err).slice(0, 512)
  }

  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: patch,
  })
}
