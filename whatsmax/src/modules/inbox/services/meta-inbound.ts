import { randomUUID } from "crypto"
import type { ChannelAccount, Contact, Conversation, MessageType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
// Admin-configured backend (Laravel: StorageManager), not the env-only disk.
import { put as storagePut } from "@/lib/storage-manager"
import { QUEUES, dispatch } from "@/lib/queue"
import { GRAPH_BASE } from "@/modules/whatsapp/services/cloud-api"
import {
  syncAvatarFromUrl,
  downloadAndStoreAvatar,
} from "@/modules/shared/services/contact-service"
import { emitDomainEvent } from "@/lib/bus"
import { onInboundMessage } from "@/modules/inbox/services/inbound-pipeline"
import { logConversationCreated } from "@/modules/inbox/services/activity"

/**
 * Meta Messenger + Instagram INBOUND webhook processor — the Next.js port of the
 * Laravel MetaWebhookController → ProcessInboundInboxMessageJob → Messenger/Instagram
 * Driver::processWebhookPayload pipeline.
 *
 * A single Meta webhook `POST` carries `object: "page"` (Messenger) or
 * `object: "instagram"`, with an `entry[]` array; each entry has a `messaging[]`
 * array of events. For each customer message we:
 *   1. resolve the connected ChannelAccount by the page/IG account id (entry.id),
 *   2. find-or-create the Contact keyed on the stable PSID/IGSID,
 *   3. find-or-create the Conversation,
 *   4. persist the inbound Message (text + downloaded attachments),
 *   5. broadcast realtime events to the inbox (same shape as WhatsApp inbound),
 *   6. run the inbound pipeline (AI auto-reply / automation / outbound webhook / notify).
 *
 * Instagram also delivers `is_echo` events — messages the business sent from the
 * Instagram app / another tool — which are recorded as OUTBOUND messages so the
 * thread stays complete (no auto-reply, no unread bump).
 */

type MetaObject = "page" | "instagram"

interface MetaAttachment {
  type?: string
  payload?: { url?: string; [k: string]: unknown }
}

interface MetaMessage {
  mid?: string
  text?: string
  is_echo?: boolean
  attachments?: MetaAttachment[]
  [k: string]: unknown
}

interface MetaEvent {
  sender?: { id?: string }
  recipient?: { id?: string }
  message?: MetaMessage
  reaction?: { mid?: string }
  read?: { mid?: string }
  postback?: { mid?: string }
  [k: string]: unknown
}

interface MetaEntry {
  id?: string
  messaging?: MetaEvent[]
  changes?: unknown[]
  [k: string]: unknown
}

export interface MetaPayload {
  object?: string
  entry?: MetaEntry[]
  [k: string]: unknown
}

// ── Idempotency ──────────────────────────────────────────────────────────────

/**
 * Reserve a webhook event id for a provider. Returns true when the event had
 * already been processed (unique violation) and must be skipped — mirrors the
 * WhatsApp inbound `alreadyProcessed` helper + Laravel WebhookIdempotencyService.
 * Any other database error fails OPEN (process rather than silently drop).
 */
async function alreadyProcessed(provider: string, eventId: string): Promise<boolean> {
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider, event_id: eventId.slice(0, 128), received_at: new Date() },
    })
    return false
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return true
    console.error("[meta-inbound] idempotency DB error — processing anyway:", (err as Error).message)
    return false
  }
}

/** Release a reserved event so a retry is allowed to process it again. */
async function releaseEvent(provider: string, eventId: string): Promise<void> {
  try {
    await prisma.inboundWebhookEvent.deleteMany({
      where: { provider, event_id: eventId.slice(0, 128) },
    })
  } catch (err) {
    console.error("[meta-inbound] idempotency release failed:", (err as Error).message)
  }
}

// ── Webhook intake (queue) ───────────────────────────────────────────────────

export const META_INBOUND_JOB = "meta-webhook"

/**
 * ProcessInboundInboxMessageJob: tries = 5, back-off 30 → 60 → 120 → 240 s.
 */
export const META_INBOUND_JOB_OPTS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 30_000 },
}

export type MetaIntakeResult = "queued" | "processed-inline" | "failed"

/**
 * Hand a verified Meta webhook to the `inbound` queue and let the route ack
 * immediately — port of MetaWebhookController@receive →
 * ProcessInboundInboxMessageJob. When Redis is unreachable the payload is
 * processed inline instead of being lost; "failed" tells the route to answer
 * non-2xx so Meta redelivers (the dedup rows were released by the processor).
 */
export async function intakeMetaWebhook(payload: MetaPayload): Promise<MetaIntakeResult> {
  try {
    await dispatch(
      QUEUES.inbound,
      META_INBOUND_JOB,
      { payload: payload as Record<string, unknown>, object: payload.object },
      META_INBOUND_JOB_OPTS
    )
    return "queued"
  } catch (err) {
    console.error("[meta-webhook] enqueue failed — processing inline:", (err as Error).message)
  }
  try {
    await processMetaPayload(payload)
    return "processed-inline"
  } catch (err) {
    console.error("[meta-webhook] inline processing failed:", (err as Error).message)
    return "failed"
  }
}

// ── Entry point ──────────────────────────────────────────────────────────────

/**
 * Process a Meta Messenger (`object: "page"`) or Instagram (`object: "instagram"`)
 * webhook payload. One bad event never aborts the batch, but it is NOT
 * swallowed either: its dedup row is released and, once the whole batch has
 * been attempted, the first error is re-thrown so the queue retries the job.
 * Events that succeeded stay deduped, so a retry only re-runs the failures.
 */
export async function processMetaPayload(
  payload: MetaPayload
): Promise<{ processed: number }> {
  const object = payload.object as MetaObject | undefined
  if (object !== "page" && object !== "instagram") {
    return { processed: 0 }
  }

  const channel: "messenger" | "instagram" = object === "page" ? "messenger" : "instagram"
  const provider = channel // "messenger" | "instagram"
  let processed = 0
  const failures: Error[] = []

  for (const entry of payload.entry ?? []) {
    const entryId = String(entry.id ?? "")
    for (const event of entry.messaging ?? []) {
      const message = event.message
      if (!message) continue // non-message event (delivery/read/postback) — skip

      const mid = message.mid
      const isEcho = Boolean(message.is_echo)
      let claimed = false

      try {
        // Echoes are business-sent messages; dedup on the persisted message id
        // (they may echo a message we already sent through the platform).
        if (isEcho) {
          if (channel !== "instagram") continue // only IG echoes are recorded
          if (mid && (await echoAlreadyRecorded(mid))) continue
          if (await handleEcho(entryId, event)) processed++
          continue
        }

        // Inbound customer message — dedup on the message mid.
        if (mid) {
          if (await alreadyProcessed(provider, mid)) continue
          claimed = true
        }
        if (await handleInbound(channel, entryId, event)) processed++
      } catch (err) {
        console.error(`[meta-inbound:${channel}] event failed:`, (err as Error).message)
        // Release the claim so the retry (or Meta's redelivery) is not deduped away.
        if (claimed && mid) await releaseEvent(provider, mid)
        failures.push(err as Error)
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(
      `[meta-inbound:${channel}] ${failures.length} event(s) failed: ${failures[0].message}`
    )
  }
  return { processed }
}

// ── Channel-account resolution ───────────────────────────────────────────────

/**
 * Resolve the connected ChannelAccount for a Messenger page id / Instagram
 * account id. The webhook `entry.id` is the page id (Messenger) or the IG
 * account id (Instagram). We match it against the ids we persisted when the
 * account was connected — stored across a few keys depending on the connect
 * flow — plus the `business_account_id` column. Matching in JS (rather than a
 * JSON-path query) keeps this robust to the varying meta_json shapes.
 */
async function resolveChannelAccount(
  channel: "messenger" | "instagram",
  entryId: string
): Promise<ChannelAccount | null> {
  if (!entryId) return null
  const accounts = await prisma.channelAccount.findMany({ where: { channel } })

  for (const account of accounts) {
    if (account.business_account_id && account.business_account_id === entryId) {
      return account
    }
    const meta = (account.meta_json ?? {}) as Record<string, unknown>
    const candidates =
      channel === "messenger"
        ? [meta.page_id]
        : [meta.instagram_page_id, meta.instagram_account_id, meta.page_id]
    if (candidates.some((c) => c != null && String(c) === entryId)) {
      return account
    }
  }

  if (accounts.length > 0) {
    console.warn(
      `[meta-inbound:${channel}] no channel account matched entry ${entryId} — message dropped`
    )
  }
  return null
}

function accountCreds(account: ChannelAccount): Record<string, string> {
  return decryptJson<Record<string, string>>(account.credentials) ?? {}
}

// ── Inbound message ──────────────────────────────────────────────────────────

async function handleInbound(
  channel: "messenger" | "instagram",
  entryId: string,
  event: MetaEvent
): Promise<boolean> {
  const senderId = String(event.sender?.id ?? "")
  if (!senderId) return false

  const account = await resolveChannelAccount(channel, entryId)
  if (!account) return false

  const workspaceId = account.workspace_id
  const contact = await resolveContact(channel, workspaceId, senderId, account)
  const { conversation, created } = await getOrCreateConversation(account, contact.id, senderId)
  // Conversation `created` hook — no actor: the contact started it.
  if (created) await logConversationCreated(conversation, null)

  const { body, type, storedMedia } = await extractMessage(channel, event, account)

  const persistedPayload = storedMedia.length
    ? { ...event, stored_media: storedMedia }
    : event

  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel,
      type: type as MessageType,
      payload: persistedPayload as never,
      body,
      status: "delivered",
      provider_message_id: event.message?.mid ?? null,
      sent_by: "human",
      sent_at: new Date(),
    },
  })

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      last_message_at: new Date(),
      last_inbound_at: new Date(),
      status: "open",
      unread_count: { increment: 1 },
    },
  })

  const contactName =
    [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null

  // The message is persisted — nothing below may fail the event, otherwise a
  // queue retry would store it a second time.
  try {
    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageReceived, {
      id: message.id,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      direction: "in",
      channel,
      type: message.type,
      body,
      payload: persistedPayload,
      status: "delivered",
      sent_at: message.sent_at,
      created_at: message.created_at,
    })
    await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
    })

    await onInboundMessage({
      workspaceId,
      channelAccountId: account.id,
      channel,
      conversationId: conversation.id,
      conversationUuid: conversation.uuid,
      contactId: contact.id,
      messageId: message.id,
      text: body,
      contactName,
    })
  } catch (err) {
    console.error(`[meta-inbound:${channel}] post-persist step failed:`, (err as Error).message)
  }

  return true
}

// ── Echo (Instagram outbound) ────────────────────────────────────────────────

/** True when a message with this provider_message_id already exists. */
async function echoAlreadyRecorded(mid: string): Promise<boolean> {
  const existing = await prisma.message.findFirst({
    where: { provider_message_id: mid },
    select: { id: true },
  })
  return existing !== null
}

/**
 * Record an Instagram echo (a business-sent message) as an OUTBOUND message on
 * the same thread. On an echo the sender is the business, so the thread is keyed
 * on the recipient (the customer). No unread bump, no inbound pipeline.
 */
async function handleEcho(entryId: string, event: MetaEvent): Promise<boolean> {
  const recipientId = String(event.recipient?.id ?? "")
  if (!recipientId) return false

  const account = await resolveChannelAccount("instagram", entryId)
  if (!account) return false

  const workspaceId = account.workspace_id
  const contact = await resolveContact("instagram", workspaceId, recipientId, account)
  const { conversation, created } = await getOrCreateConversation(
    account,
    contact.id,
    recipientId
  )
  if (created) await logConversationCreated(conversation, null)

  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel: "instagram",
      type: "text",
      payload: event as never,
      body: event.message?.text ?? "",
      status: "sent",
      provider_message_id: event.message?.mid ?? null,
      sent_by: "human",
      sent_at: new Date(),
    },
  })

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { last_message_at: new Date(), status: "open" },
  })

  await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, {
    id: message.id,
    conversation_id: conversation.id,
    conversation_uuid: conversation.uuid,
    direction: "out",
    channel: "instagram",
    type: "text",
    body: message.body,
    payload: message.payload ?? null,
    status: "sent",
    sent_at: message.sent_at,
    created_at: message.created_at,
  })
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: conversation.uuid,
  })

  return true
}

// ── Contact resolution ───────────────────────────────────────────────────────

/**
 * Find-or-create the contact for a Messenger PSID / Instagram IGSID, keyed on
 * the stable id stored in custom_fields so repeat messages map to ONE contact.
 * Backfills the display name and avatar from the platform profile when available.
 */
async function resolveContact(
  channel: "messenger" | "instagram",
  workspaceId: number,
  externalId: string,
  account: ChannelAccount
): Promise<Contact> {
  const psidKey = channel === "messenger" ? "messenger_psid" : "instagram_psid"
  const creds = accountCreds(account)

  const profile =
    channel === "messenger"
      ? await fetchMessengerProfile(
          externalId,
          creds.page_access_token ?? creds.access_token ?? "",
          String((account.meta_json as Record<string, unknown>)?.page_id ?? "")
        )
      : await fetchInstagramProfile(externalId, creds.access_token ?? creds.page_access_token ?? "")

  let firstName = profile.first_name ?? null
  let lastName = profile.last_name ?? null
  // Instagram users without a display name fall back to their @username
  // (InstagramDriver::resolveInstagramContact: name ?? username).
  const displayName =
    profile.name || (channel === "instagram" ? profile.username : undefined) || ""
  if (!firstName && displayName.trim()) {
    const parts = String(displayName).trim().split(/\s+/)
    firstName = parts[0] ?? null
    lastName = parts.slice(1).join(" ") || null
  }

  const existing = await prisma.contact.findFirst({
    where: {
      workspace_id: workspaceId,
      custom_fields: { path: `$.${psidKey}`, equals: externalId },
    },
  })

  if (!existing) {
    const customFields: Record<string, string> = { [psidKey]: externalId }
    if (channel === "instagram" && profile.username) {
      customFields.instagram_username = String(profile.username)
    }
    const contact = await prisma.contact.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        source: channel,
        first_name: firstName,
        last_name: lastName,
        custom_fields: customFields as never,
      },
    })
    await emitDomainEvent("contact.created", {
      workspace_id: workspaceId,
      id: contact.id,
      name: [firstName, lastName].filter(Boolean).join(" ").trim() || null,
      phone: null,
      email: null,
      created_at: contact.created_at.toISOString(),
    })
    await storeContactAvatar(channel, contact, profile.profile_pic)
    return contact
  }

  // Backfill name / username only when learned and the contact has none
  // (never clobber a manually edited contact).
  const updates: Record<string, unknown> = {}
  if (firstName && !existing.first_name) {
    updates.first_name = firstName
    updates.last_name = lastName
  }
  if (channel === "instagram" && profile.username) {
    const cf = (existing.custom_fields ?? {}) as Record<string, unknown>
    if (cf.instagram_username !== profile.username) {
      updates.custom_fields = { ...cf, instagram_username: profile.username }
    }
  }
  const contact =
    Object.keys(updates).length > 0
      ? await prisma.contact.update({ where: { id: existing.id }, data: updates as never })
      : existing

  await storeContactAvatar(channel, contact, profile.profile_pic)
  return contact
}

/**
 * Persist the contact avatar. Messenger profile_pic URLs are signed and expire,
 * so download + re-host (only when the contact has no avatar yet). Instagram
 * profile pics are synced via the stable URL path.
 */
async function storeContactAvatar(
  channel: "messenger" | "instagram",
  contact: Contact,
  profilePic: string | undefined
): Promise<void> {
  if (!profilePic) return
  if (channel === "messenger") {
    if (!contact.avatar) await downloadAndStoreAvatar(contact, profilePic)
  } else {
    await syncAvatarFromUrl(contact, profilePic)
  }
}

// ── Conversation resolution ──────────────────────────────────────────────────

/**
 * Find-or-create the conversation for (workspace, contact, channel account) —
 * mirrors the Laravel `Conversation::firstOrCreate` on those keys, reusing an
 * existing thread regardless of status so a re-opened DM lands on the same one.
 */
async function getOrCreateConversation(
  account: ChannelAccount,
  contactId: number,
  externalThreadId: string
): Promise<{ conversation: Conversation; created: boolean }> {
  const existing = await prisma.conversation.findFirst({
    where: {
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
    },
    orderBy: { last_message_at: "desc" },
  })
  if (existing) return { conversation: existing, created: false }

  const conversation = await prisma.conversation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
      external_thread_id: externalThreadId,
      status: "open",
      assigned_to: "bot",
      last_message_at: new Date(),
    },
  })
  return { conversation, created: true }
}

// ── Message body + media extraction ──────────────────────────────────────────

const ATTACHMENT_TYPE_MAP: Record<string, MessageType> = {
  image: "image",
  video: "video",
  audio: "audio",
  file: "document",
}

interface ExtractedMessage {
  body: string
  type: MessageType
  storedMedia: { type: string; url: string; original_url: string }[]
}

/**
 * Extract the plain-text body, message type and any downloaded media for an
 * inbound Messenger/Instagram message. Attachment URLs from Meta CDN are signed
 * and expire, so we download + re-host them via `@/lib/storage`.
 */
async function extractMessage(
  channel: "messenger" | "instagram",
  event: MetaEvent,
  _account: ChannelAccount
): Promise<ExtractedMessage> {
  const message = event.message ?? {}
  const text = typeof message.text === "string" ? message.text : ""
  const attachments = Array.isArray(message.attachments) ? message.attachments : []

  if (attachments.length === 0) {
    return { body: text || "", type: "text", storedMedia: [] }
  }

  let type: MessageType = "text"
  const storedMedia: ExtractedMessage["storedMedia"] = []

  for (const att of attachments) {
    const attType = String(att.type ?? "").toLowerCase()
    const url = att.payload?.url
    if (!url) continue
    const mapped = ATTACHMENT_TYPE_MAP[attType]
    if (mapped && type === "text") type = mapped

    const stored = await downloadMedia(channel, url, attType, event.message?.mid ?? "")
    if (stored) {
      storedMedia.push({ type: attType || "file", url: stored, original_url: url })
    } else {
      storedMedia.push({ type: attType || "file", url, original_url: url })
    }
  }

  const firstAttType = String(attachments[0]?.type ?? "attachment").toLowerCase()
  const body = text || `[${firstAttType}]`
  return { body, type, storedMedia }
}

/** Download a Meta attachment and re-host it locally; returns the public path/URL. */
async function downloadMedia(
  channel: string,
  url: string,
  attType: string,
  mid: string
): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const contentType = res.headers.get("content-type") ?? "application/octet-stream"
    const body = Buffer.from(await res.arrayBuffer())
    const ext = extensionFor(attType, contentType)
    const key = `inbox-media/${channel}/${mid || Date.now()}_${randomUUID()}${ext}`
    const stored = await storagePut(key, body, contentType)
    return stored.url
  } catch (err) {
    console.warn(`[meta-inbound:${channel}] media download failed:`, (err as Error).message)
    return null
  }
}

function extensionFor(attType: string, contentType: string): string {
  const ct = contentType.toLowerCase()
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg"
  if (ct.includes("png")) return ".png"
  if (ct.includes("gif")) return ".gif"
  if (ct.includes("webp")) return ".webp"
  if (ct.includes("mp4")) return ".mp4"
  if (ct.includes("mpeg") || ct.includes("mp3")) return ".mp3"
  if (ct.includes("ogg")) return ".ogg"
  if (ct.includes("pdf")) return ".pdf"
  if (attType === "image") return ".jpg"
  if (attType === "video") return ".mp4"
  if (attType === "audio") return ".mp3"
  return ""
}

// ── Profile fetching ─────────────────────────────────────────────────────────

interface SenderProfile {
  first_name?: string
  last_name?: string
  name?: string
  username?: string
  profile_pic?: string
}

async function graphGet(
  url: string,
  token: string
): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    })
    const text = await res.text()
    let json: Record<string, unknown> = {}
    try {
      json = text ? JSON.parse(text) : {}
    } catch {
      /* keep {} */
    }
    return { ok: res.ok, json }
  } catch {
    return { ok: false, json: {} }
  }
}

/**
 * Fetch a Messenger sender's profile. Tries the User Profile API first, then
 * falls back to the Page Conversations API (which the page owns and therefore
 * works under standard access where the User Profile API needs Advanced Access).
 * Ports MessengerDriver::fetchSenderProfile.
 */
async function fetchMessengerProfile(
  psid: string,
  pageToken: string,
  pageId: string
): Promise<SenderProfile> {
  if (!psid || !pageToken) return {}

  // 1. User Profile API
  const profile = await graphGet(
    `${GRAPH_BASE}/${psid}?fields=first_name,last_name,profile_pic`,
    pageToken
  )
  if (profile.ok && (profile.json.first_name || profile.json.last_name)) {
    return profile.json as SenderProfile
  }

  // 2. Page Conversations API (fallback)
  if (pageId) {
    const conv = await graphGet(
      `${GRAPH_BASE}/${pageId}/conversations?platform=messenger&user_id=${encodeURIComponent(psid)}&fields=participants`,
      pageToken
    )
    if (conv.ok) {
      const data = conv.json.data as
        | { participants?: { data?: { id?: string; name?: string }[] } }[]
        | undefined
      const participants = data?.[0]?.participants?.data ?? []
      for (const p of participants) {
        if (p.id === psid && p.name) {
          const parts = String(p.name).trim().split(/\s+/)
          return { first_name: parts[0], last_name: parts.slice(1).join(" ") || undefined }
        }
      }
    }
  }

  return {}
}

/**
 * Fetch an Instagram sender's public profile (name, username, profile picture).
 * Ports InstagramDriver::fetchSenderProfile.
 */
async function fetchInstagramProfile(igsid: string, pageToken: string): Promise<SenderProfile> {
  if (!igsid || !pageToken) return {}
  const res = await graphGet(`${GRAPH_BASE}/${igsid}?fields=name,username,profile_pic`, pageToken)
  if (!res.ok) return {}
  return res.json as SenderProfile
}
