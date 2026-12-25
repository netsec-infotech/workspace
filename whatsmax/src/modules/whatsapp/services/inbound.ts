import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { onInboundMessage } from "@/modules/inbox/services/inbound-pipeline"
import { logConversationCreated } from "@/modules/inbox/services/activity"
import { upsertContact } from "@/modules/shared/services/contact-service"
import {
  applyTemplateStatusUpdate,
  applyPhoneNumberUpdate,
} from "@/modules/whatsapp/services/template-status"
import {
  buildRecipientPatch,
  extractInboundBody,
  inboundSentAt,
  mapInboundType,
  mapStatus,
  shouldApplyStatus,
  type WaMessage,
  type WaStatus,
} from "@/modules/whatsapp/services/inbound-mapping"

/**
 * Inbound Meta WhatsApp Cloud API webhook processor — port of
 * WhatsappDriver::processWebhookPayload (processInboundMessage +
 * processStatusUpdate). Runs on the `inbound` queue
 * (src/workers/handlers/whatsapp-inbound.ts), like ProcessInboundMessageJob.
 */

interface WaValue {
  metadata?: { phone_number_id?: string }
  contacts?: { wa_id: string; profile?: { name?: string } }[]
  messages?: WaMessage[]
  statuses?: WaStatus[]
}

export interface WhatsappWebhookPayload {
  entry?: { id?: string; changes?: { field?: string; value?: WaValue }[] }[]
}

const PHONE_FIELDS = new Set([
  "phone_number_name_update",
  "phone_number_quality_update",
  "account_update",
])

/** Provider key of the per-message idempotency rows (Laravel: `whatsapp_msg`). */
export const MSG_DEDUP_PROVIDER = "whatsapp_msg"

/**
 * A claim with no persisted message older than this is treated as abandoned
 * (the worker died between claiming and persisting) and may be re-claimed.
 */
const STALE_CLAIM_MS = 2 * 60_000

// ── Idempotency (port of WebhookIdempotencyService) ─────────────────────────

/** Atomically record an event. True when it is new (this caller owns it). */
export async function claimWebhookEvent(provider: string, eventId: string): Promise<boolean> {
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider, event_id: eventId.slice(0, 128), received_at: new Date() },
    })
    return true
  } catch (err) {
    // P2002 = unique violation → seen before. Any other DB error fails open
    // (process the event rather than silently drop it), like Laravel.
    if ((err as { code?: string }).code === "P2002") return false
    console.error("[whatsapp-inbound] idempotency DB error — processing anyway:", (err as Error).message)
    return true
  }
}

/** Release a recorded event so a retry is allowed to process it again. */
export async function releaseWebhookEvent(provider: string, eventId: string): Promise<void> {
  try {
    await prisma.inboundWebhookEvent.deleteMany({
      where: { provider, event_id: eventId.slice(0, 128) },
    })
  } catch (err) {
    console.error("[whatsapp-inbound] idempotency release failed:", (err as Error).message)
  }
}

/**
 * Claim an inbound message id. Returns false for a genuine duplicate. A claim
 * whose message was never persisted is taken over once it is stale, so a
 * crashed worker cannot permanently swallow a message.
 */
async function claimMessage(msgId: string): Promise<boolean> {
  if (await claimWebhookEvent(MSG_DEDUP_PROVIDER, msgId)) return true

  const existing = await prisma.message.findFirst({
    where: { provider_message_id: msgId, direction: "in" },
    select: { id: true },
  })
  if (existing) return false

  const stale = await prisma.inboundWebhookEvent.updateMany({
    where: {
      provider: MSG_DEDUP_PROVIDER,
      event_id: msgId.slice(0, 128),
      received_at: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
    },
    data: { received_at: new Date() },
  })
  // count=1 → we re-claimed an abandoned row; 0 → another worker holds it.
  return stale.count > 0
}

// ── Entry point ─────────────────────────────────────────────────────────────

/**
 * Process a full webhook payload: template-status + phone-number changes,
 * inbound messages and delivery statuses.
 *
 * Throws (after releasing the affected idempotency rows) when a message or
 * status could not be persisted, so the queue retries the job. Everything
 * already persisted is skipped on the retry via the per-message claim and the
 * never-downgrade status guard.
 */
export async function processWhatsappPayload(
  payload: WhatsappWebhookPayload
): Promise<{ processed: number }> {
  let processed = 0
  const failures: string[] = []

  for (const entry of payload.entry ?? []) {
    const wabaId = String(entry.id ?? "")

    for (const change of entry.changes ?? []) {
      const field = String(change.field ?? "")
      const value = (change.value ?? {}) as WaValue

      if (field === "message_template_status_update") {
        await applyTemplateStatusUpdate(wabaId, value as Record<string, unknown>)
        continue
      }
      if (PHONE_FIELDS.has(field)) {
        await applyPhoneNumberUpdate(value as Record<string, unknown>)
        continue
      }

      for (const msg of value.messages ?? []) {
        try {
          if (await processInboundMessage(value, msg)) processed++
        } catch (err) {
          if (msg.id) await releaseWebhookEvent(MSG_DEDUP_PROVIDER, String(msg.id))
          failures.push(`message ${msg.id ?? "?"}: ${(err as Error).message}`)
        }
      }

      // Statuses are processed independent of the channel-account lookup —
      // campaign recipients have no conversation/channel account at all.
      for (const status of value.statuses ?? []) {
        try {
          if (await processStatusUpdate(status)) processed++
        } catch (err) {
          failures.push(`status ${status.id ?? "?"}: ${(err as Error).message}`)
        }
      }
    }
  }

  if (failures.length) {
    throw new Error(`WhatsApp webhook processing failed — ${failures.join("; ")}`)
  }
  return { processed }
}

// ── Inbound messages ────────────────────────────────────────────────────────

/** @returns true when a new message was persisted. */
async function processInboundMessage(value: WaValue, msg: WaMessage): Promise<boolean> {
  const msgId = msg.id ? String(msg.id) : null
  const phoneNumberId = value.metadata?.phone_number_id ?? ""
  const fromPhone = String(msg.from ?? "")

  const account = phoneNumberId
    ? await prisma.channelAccount.findFirst({
        where: { channel: "whatsapp", phone_number_id: phoneNumberId },
      })
    : null
  if (!account) {
    // Not retryable: without a workspace the message would be invisible.
    console.warn("[whatsapp-inbound] dropped — no channel_account match", {
      phone_number_id: phoneNumberId,
      from: fromPhone,
      msg_id: msgId,
    })
    return false
  }
  if (!fromPhone) return false

  if (msgId && !(await claimMessage(msgId))) return false

  if (msg.type === "unsupported" || (Array.isArray(msg.errors) && msg.errors.length)) {
    console.info("[whatsapp-inbound] unsupported payload", { type: msg.type, msg })
  }

  const workspaceId = account.workspace_id
  const phoneE164 = fromPhone.startsWith("+") ? fromPhone : `+${fromPhone}`
  const profileName =
    value.contacts?.find((c) => c.wa_id === fromPhone)?.profile?.name?.trim() || null

  // Shared contact service → `contact.created` domain event (automations +
  // outbound webhooks) fires for new contacts. The WhatsApp profile name only
  // seeds a NEW contact; it never overwrites a name an agent has edited.
  const known = await prisma.contact.findFirst({
    where: { workspace_id: workspaceId, phone_e164: phoneE164 },
    select: { id: true },
  })
  const [first, ...rest] = (profileName ?? "").split(/\s+/)
  const contact = await upsertContact(workspaceId, {
    phone_e164: phoneE164,
    opt_in_whatsapp: true,
    source: "whatsapp_inbound",
    ...(!known && first ? { first_name: first, last_name: rest.join(" ") || null } : {}),
  })

  const conversation = await getOrCreateConversation(account, contact.id, fromPhone)

  const body = extractInboundBody(msg)
  const sentAt = inboundSentAt(msg)
  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel: "whatsapp",
      type: mapInboundType(msg.type),
      body,
      payload: msg as never,
      provider_message_id: msgId,
      status: "delivered",
      sent_by: "human",
      sent_at: sentAt,
    },
  })

  // If the contact replies after we responded, reset first_response_at so the
  // next response cycle is measured afresh (WhatsappDriver.php:312-316).
  const resetFirstResponse =
    conversation.first_response_at &&
    conversation.last_inbound_at &&
    sentAt > conversation.first_response_at

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: "open",
      last_message_at: sentAt,
      last_inbound_at: sentAt,
      unread_count: { increment: 1 },
      ...(conversation.external_thread_id ? {} : { external_thread_id: fromPhone }),
      ...(resetFirstResponse ? { first_response_at: null } : {}),
    },
  })

  // ── Everything below is best-effort: the message is persisted, so a failure
  //    here must not fail the job (a retry would be deduped anyway). ─────────
  try {
    // Payload mirrors MessageReceived::broadcastWith (+ conversation_uuid).
    const event = {
      id: message.id,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      direction: "in",
      channel: "whatsapp",
      type: message.type,
      body,
      payload: msg,
      status: "delivered",
      sent_at: message.sent_at?.toISOString() ?? null,
      created_at: message.created_at.toISOString(),
    }
    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageReceived, event)
    await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
      conversation_id: conversation.id,
      status: "open",
      last_message: event,
    })
    await onInboundMessage({
      workspaceId,
      channelAccountId: account.id,
      channel: "whatsapp",
      conversationId: conversation.id,
      conversationUuid: conversation.uuid,
      contactId: contact.id,
      messageId: message.id,
      text: body,
      contactName: profileName,
    })
  } catch (err) {
    console.error("[whatsapp-inbound] post-persist pipeline failed:", (err as Error).message)
  }

  return true
}

/**
 * firstOrCreate on (workspace, contact, channel account) regardless of status —
 * a resolved/snoozed thread is re-opened by the caller instead of spawning a
 * duplicate conversation (WhatsappDriver.php:252-255).
 */
async function getOrCreateConversation(
  account: { id: number; workspace_id: number },
  contactId: number,
  externalThreadId: string
) {
  const existing = await prisma.conversation.findFirst({
    where: {
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
    },
    // Legacy data may hold several threads per contact: prefer the live one.
    orderBy: [{ last_message_at: "desc" }, { id: "desc" }],
  })
  if (existing) return existing
  const created = await prisma.conversation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
      external_thread_id: externalThreadId,
      status: "open",
      assigned_to: "bot",
    },
  })
  // Activity trail `created` hook (Conversation::created) — the contact started it.
  await logConversationCreated(created, null)
  return created
}

// ── Delivery statuses ───────────────────────────────────────────────────────

/** @returns true when a message or campaign recipient row was updated. */
async function processStatusUpdate(status: WaStatus): Promise<boolean> {
  const providerId = status.id ? String(status.id) : null
  const mapped = mapStatus(status.status)
  if (!providerId || !mapped) return false
  let touched = false

  // 1. Inbox `messages` row for this wamid — never downgrade.
  const message = await prisma.message.findFirst({
    where: { provider_message_id: providerId },
    include: { conversation: { select: { id: true, uuid: true } } },
  })
  if (message && shouldApplyStatus(message.status, mapped)) {
    if (message.status !== mapped) {
      await prisma.message.update({ where: { id: message.id }, data: { status: mapped } })
    }
    touched = true
    // Payload mirrors MessageStatusUpdated::broadcastWith.
    await broadcast(CHANNELS.conversation(message.conversation.uuid), EVENTS.messageStatus, {
      id: message.id,
      conversation_id: message.conversation.id,
      conversation_uuid: message.conversation.uuid,
      status: mapped,
      provider_message_id: providerId,
    })
  }

  // 2. `campaign_recipients` row for this wamid (separate table).
  const recipient = await prisma.campaignRecipient.findFirst({
    where: { provider_message_id: providerId },
  })
  if (recipient) {
    const patch = buildRecipientPatch(recipient, mapped, status)
    if (patch) {
      await prisma.campaignRecipient.update({ where: { id: recipient.id }, data: patch })
      touched = true
    }
  }

  return touched
}
