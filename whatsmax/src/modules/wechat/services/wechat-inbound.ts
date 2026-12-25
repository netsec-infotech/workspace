import { randomUUID } from "crypto"
import type { ChannelAccount, Contact, Conversation, MessageType } from "@prisma/client"
import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
// Admin-configured backend (Laravel: StorageManager), not the env-only disk.
import { put as storagePut } from "@/lib/storage-manager"
import { QUEUES, dispatch } from "@/lib/queue"
import { syncAvatarFromUrl } from "@/modules/shared/services/contact-service"
import { onInboundMessage } from "@/modules/inbox/services/inbound-pipeline"
import { logConversationCreated } from "@/modules/inbox/services/activity"
import { oaFor, rememberOaId } from "./wechat-connect"
import { WechatApiError, type WechatOa } from "./wechat-api"

/**
 * WeChat Official Account INBOUND processor — the WeChat counterpart of
 * `meta-inbound.ts`.
 *
 * A WeChat callback carries exactly ONE message (not Meta's `entry[]` batch),
 * already parsed from XML into a flat map by `wechat-crypto.parseWechatXml`. For
 * each customer message we:
 *   1. resolve the connected ChannelAccount (the webhook route did this from the
 *      URL token and passes the id),
 *   2. find-or-create the Contact keyed on the stable OpenID,
 *   3. find-or-create the Conversation (`external_thread_id` = OpenID, which is
 *      also the outbound send address),
 *   4. persist the inbound Message, downloading and re-hosting any media,
 *   5. broadcast realtime events to the inbox (same shape as WhatsApp inbound),
 *   6. run the inbound pipeline (AI auto-reply / automation / outbound webhook /
 *      notify).
 *
 * WeChat expects the HTTP response within 5 seconds, so the route acks with
 * `success` and this runs on the `inbound` queue. Replies therefore never go
 * back in the HTTP response — they are sent through the customer-service API by
 * the wechat channel driver, which is also what makes the normal agent/chatbot
 * send path work unchanged.
 *
 * `event` callbacks (subscribe / unsubscribe / menu clicks) are persisted so the
 * thread tells the whole story, but the pipeline gets an EMPTY text for them: a
 * subscribe is not something the customer said, so a welcome rule should fire
 * while the chatbot should not try to answer it.
 */

// ── Types ────────────────────────────────────────────────────────────────────

/** A parsed WeChat callback, flattened from its XML by `parseWechatXml`. */
export type WechatXmlMessage = Record<string, string>

export interface WechatInboundJob {
  channelAccountId: number
  message: WechatXmlMessage
}

export const WECHAT_INBOUND_JOB = "wechat-webhook"

/** Same retry ladder as the Meta inbound job (5 tries, 30 → 60 → 120 → 240 s). */
export const WECHAT_INBOUND_JOB_OPTS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 30_000 },
}

export type WechatIntakeResult = "queued" | "processed-inline" | "failed"

// ── Idempotency ──────────────────────────────────────────────────────────────

const PROVIDER = "wechat"

/**
 * The id WeChat traffic is deduplicated on. Ordinary messages carry `MsgId`;
 * events do not, so they are keyed on sender + event + timestamp, which is
 * exactly what WeChat repeats when it retries a delivery.
 */
export function wechatEventId(message: WechatXmlMessage): string {
  if (message.MsgId) return `msg:${message.MsgId}`
  const parts = [
    message.FromUserName ?? "",
    message.Event ?? message.MsgType ?? "",
    message.EventKey ?? "",
    message.CreateTime ?? "",
  ]
  return `evt:${parts.join(":")}`
}

/**
 * Reserve an event id. Returns true when it had already been processed (unique
 * violation) and must be skipped. Any other database error fails OPEN (process
 * rather than silently drop) — same contract as `meta-inbound.alreadyProcessed`.
 */
async function alreadyProcessed(eventId: string): Promise<boolean> {
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider: PROVIDER, event_id: eventId.slice(0, 128), received_at: new Date() },
    })
    return false
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return true
    console.error("[wechat-inbound] idempotency DB error — processing anyway:", (err as Error).message)
    return false
  }
}

/** Release a reserved event so a retry is allowed to process it again. */
async function releaseEvent(eventId: string): Promise<void> {
  try {
    await prisma.inboundWebhookEvent.deleteMany({
      where: { provider: PROVIDER, event_id: eventId.slice(0, 128) },
    })
  } catch (err) {
    console.error("[wechat-inbound] idempotency release failed:", (err as Error).message)
  }
}

// ── Webhook intake (queue) ───────────────────────────────────────────────────

/**
 * Hand a verified WeChat callback to the `inbound` queue so the route can ack
 * inside WeChat's 5-second budget. When Redis is unreachable the message is
 * processed inline instead of being lost; "failed" tells the route to answer
 * non-2xx so WeChat redelivers (it retries three times).
 */
export async function intakeWechatWebhook(job: WechatInboundJob): Promise<WechatIntakeResult> {
  try {
    await dispatch(
      QUEUES.inbound,
      WECHAT_INBOUND_JOB,
      job as unknown as Record<string, unknown>,
      WECHAT_INBOUND_JOB_OPTS
    )
    return "queued"
  } catch (err) {
    console.error("[wechat-webhook] enqueue failed — processing inline:", (err as Error).message)
  }
  try {
    await processWechatMessage(job)
    return "processed-inline"
  } catch (err) {
    console.error("[wechat-webhook] inline processing failed:", (err as Error).message)
    return "failed"
  }
}

// ── Entry point ──────────────────────────────────────────────────────────────

/**
 * Process one WeChat callback. Throws on failure so the queue retries, having
 * first released the dedup row — a redelivery must not be discarded as a
 * duplicate of the attempt that failed.
 */
export async function processWechatMessage(
  job: WechatInboundJob
): Promise<{ processed: boolean }> {
  const message = job.message ?? {}
  const openId = String(message.FromUserName ?? "")
  if (!openId) return { processed: false }

  const account = await prisma.channelAccount.findFirst({
    where: { id: job.channelAccountId, channel: "wechat" },
  })
  if (!account) {
    console.warn(`[wechat-inbound] channel account ${job.channelAccountId} is gone — message dropped`)
    return { processed: false }
  }

  const eventId = wechatEventId(message)
  if (await alreadyProcessed(eventId)) return { processed: false }

  try {
    // The OA's own `gh_…` id only ever reaches us on a callback; keep it for
    // support and for the account card.
    if (message.ToUserName) await rememberOaId(account, String(message.ToUserName))
    await handleInbound(account, message)
    return { processed: true }
  } catch (err) {
    await releaseEvent(eventId)
    throw err
  }
}

// ── Inbound message ──────────────────────────────────────────────────────────

async function handleInbound(
  account: ChannelAccount,
  message: WechatXmlMessage
): Promise<void> {
  const openId = String(message.FromUserName)
  const workspaceId = account.workspace_id
  const oa = oaFor(account)

  const contact = await resolveContact(workspaceId, openId, oa)
  const { conversation, created } = await getOrCreateConversation(account, contact.id, openId)
  // Conversation `created` hook — no actor: the contact started it.
  if (created) await logConversationCreated(conversation, null)

  const extracted = await extractMessage(account, message, oa)

  const payload: Record<string, unknown> = { ...message, ...(extracted.extra ?? {}) }
  if (extracted.storedMedia.length > 0) payload.stored_media = extracted.storedMedia

  const persisted = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel: "wechat",
      type: extracted.type,
      payload: payload as never,
      body: extracted.body,
      status: "delivered",
      provider_message_id: message.MsgId ? String(message.MsgId) : null,
      sent_by: "human",
      sent_at: wechatTimestamp(message.CreateTime),
    },
  })

  // An unsubscribe is the end of the thread, not a new unread message.
  const isUnsubscribe = message.MsgType === "event" && message.Event === "unsubscribe"
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      last_message_at: new Date(),
      last_inbound_at: new Date(),
      status: "open",
      ...(isUnsubscribe ? {} : { unread_count: { increment: 1 } }),
    },
  })

  const contactName =
    [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null

  // The message is persisted — nothing below may fail the event, otherwise a
  // queue retry would store it a second time.
  try {
    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageReceived, {
      id: persisted.id,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      direction: "in",
      channel: "wechat",
      type: persisted.type,
      body: persisted.body,
      payload,
      status: "delivered",
      sent_at: persisted.sent_at,
      created_at: persisted.created_at,
    })
    await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
    })

    await onInboundMessage({
      workspaceId,
      channelAccountId: account.id,
      channel: "wechat",
      conversationId: conversation.id,
      conversationUuid: conversation.uuid,
      contactId: contact.id,
      messageId: persisted.id,
      // Events carry no customer words — see the file header.
      text: extracted.pipelineText,
      contactName,
    })
  } catch (err) {
    console.error("[wechat-inbound] post-persist step failed:", (err as Error).message)
  }
}

/** WeChat's `CreateTime` is unix seconds; fall back to now when it is missing. */
function wechatTimestamp(createTime: string | undefined): Date {
  const seconds = Number(createTime ?? 0)
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date()
}

// ── Contact resolution ───────────────────────────────────────────────────────

/**
 * Find-or-create the contact for a WeChat OpenID, keyed on it in custom_fields
 * so repeat messages map to ONE contact.
 *
 * The profile lookup (nickname + avatar) only works for a verified Service
 * Account and only while the user is subscribed, so a failure is normal and
 * leaves the contact unnamed rather than failing the message.
 */
async function resolveContact(
  workspaceId: number,
  openId: string,
  oa: WechatOa | null
): Promise<Contact> {
  const existing = await prisma.contact.findFirst({
    where: {
      workspace_id: workspaceId,
      custom_fields: { path: "$.wechat_openid", equals: openId },
    },
  })

  // Only spend an API call when there is something to learn: a new contact, or
  // an existing one we never managed to name.
  const profile = !existing || !existing.first_name ? await fetchProfile(oa, openId) : {}
  const nickname = (profile.nickname ?? "").trim()

  if (!existing) {
    const contact = await prisma.contact.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        source: "wechat",
        first_name: nickname || null,
        custom_fields: { wechat_openid: openId } as never,
      },
    })
    await emitDomainEvent("contact.created", {
      workspace_id: workspaceId,
      id: contact.id,
      name: nickname || null,
      phone: null,
      email: null,
      created_at: contact.created_at.toISOString(),
    })
    if (profile.headimgurl) await syncAvatarFromUrl(contact, profile.headimgurl)
    return contact
  }

  // Backfill the name only when learned and the contact has none — never clobber
  // a manually edited contact.
  const contact =
    nickname && !existing.first_name
      ? await prisma.contact.update({
          where: { id: existing.id },
          data: { first_name: nickname },
        })
      : existing

  if (profile.headimgurl) await syncAvatarFromUrl(contact, profile.headimgurl)
  return contact
}

async function fetchProfile(
  oa: WechatOa | null,
  openId: string
): Promise<{ nickname?: string; headimgurl?: string }> {
  if (!oa) return {}
  try {
    const info = await oa.userInfo(openId)
    return { nickname: info.nickname, headimgurl: info.headimgurl }
  } catch (err) {
    // 48001 (no permission) and 40003 (not a follower) are expected on
    // unverified accounts — log at warn and carry on with an unnamed contact.
    console.warn("[wechat-inbound] profile lookup failed:", (err as Error).message)
    return {}
  }
}

// ── Conversation resolution ──────────────────────────────────────────────────

/**
 * Find-or-create the conversation for (workspace, contact, channel account),
 * reusing an existing thread regardless of status so a customer who comes back
 * lands on the same one. Mirrors `meta-inbound.getOrCreateConversation`.
 */
async function getOrCreateConversation(
  account: ChannelAccount,
  contactId: number,
  openId: string
): Promise<{ conversation: Conversation; created: boolean }> {
  const existing = await prisma.conversation.findFirst({
    where: {
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
    },
    orderBy: { last_message_at: "desc" },
  })

  if (existing) {
    // The OpenID is the send address, so a thread created by an outbound-first
    // flow (or an older row) must not stay without one.
    if (!existing.external_thread_id) {
      return {
        conversation: await prisma.conversation.update({
          where: { id: existing.id },
          data: { external_thread_id: openId },
        }),
        created: false,
      }
    }
    return { conversation: existing, created: false }
  }

  const conversation = await prisma.conversation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: account.workspace_id,
      contact_id: contactId,
      channel_account_id: account.id,
      external_thread_id: openId,
      status: "open",
      assigned_to: "bot",
      last_message_at: new Date(),
    },
  })
  return { conversation, created: true }
}

// ── Message body + media extraction ──────────────────────────────────────────

interface ExtractedMessage {
  body: string
  type: MessageType
  /** Re-hosted media, in the shape `message-bubble.tsx` reads. */
  storedMedia: { type: string; url: string; media_id?: string }[]
  /** What the auto-reply / automation pipeline treats as the customer's words. */
  pipelineText: string
  /**
   * Normalized additions merged into the persisted payload, so the inbox
   * renders a WeChat message with the same reader it uses for every channel
   * (`payload.location` for `LocationCard`).
   */
  extra?: Record<string, unknown>
}

/**
 * Human-readable summary of an event callback. Kept in the `[bracket]` form the
 * inbox already treats as a placeholder rather than a caption.
 */
function eventBody(message: WechatXmlMessage): string {
  const event = String(message.Event ?? "").toLowerCase()
  const key = message.EventKey ? ` ${message.EventKey}` : ""
  switch (event) {
    case "subscribe":
      return "[subscribed]"
    case "unsubscribe":
      return "[unsubscribed]"
    case "scan":
      return `[scanned qr${key}]`
    case "click":
      return `[menu click${key}]`
    case "view":
      return `[opened link${key}]`
    case "location":
      return "[shared location]"
    default:
      return `[${event || "event"}${key}]`
  }
}

/**
 * Extract the body, message type and any re-hosted media for one callback.
 *
 * Media arrives as a `MediaId` valid for 3 days, so it is downloaded through the
 * authenticated media endpoint and re-hosted immediately — the same reason
 * meta-inbound re-hosts Meta's signed CDN URLs. A download failure degrades to a
 * placeholder body instead of failing the message: losing the picture is better
 * than losing the conversation.
 */
async function extractMessage(
  account: ChannelAccount,
  message: WechatXmlMessage,
  oa: WechatOa | null
): Promise<ExtractedMessage> {
  const msgType = String(message.MsgType ?? "").toLowerCase()

  if (msgType === "event") {
    const body = eventBody(message)
    // Events are not customer words: a welcome rule should fire, a chatbot
    // should not answer. Empty text is what makes both true.
    return { body, type: "text", storedMedia: [], pipelineText: "" }
  }

  if (msgType === "text") {
    const content = message.Content ?? ""
    return { body: content, type: "text", storedMedia: [], pipelineText: content }
  }

  if (msgType === "location") {
    const label = message.Label ?? ""
    const body = label || "[location]"
    return {
      body,
      type: "location",
      storedMedia: [],
      pipelineText: label,
      extra: {
        location: {
          latitude: Number(message.Location_X ?? 0),
          longitude: Number(message.Location_Y ?? 0),
          name: label || null,
          address: label || null,
        },
      },
    }
  }

  if (msgType === "link") {
    const title = message.Title ?? ""
    const url = message.Url ?? ""
    const body = [title, url].filter(Boolean).join("\n") || "[link]"
    return { body, type: "text", storedMedia: [], pipelineText: body }
  }

  const mediaTypes: Record<string, { type: MessageType; kind: string }> = {
    image: { type: "image", kind: "image" },
    voice: { type: "audio", kind: "audio" },
    video: { type: "video", kind: "video" },
    shortvideo: { type: "video", kind: "video" },
  }
  const mapped = mediaTypes[msgType]
  if (!mapped) {
    // Unknown / unsupported MsgType (music, miniprogrampage, …). Persist it so
    // the agent sees that something arrived.
    return {
      body: `[${msgType || "unsupported"}]`,
      type: "unsupported",
      storedMedia: [],
      pipelineText: "",
    }
  }

  const mediaId = message.MediaId ?? ""
  const stored = mediaId ? await downloadMedia(account, oa, mediaId, mapped.kind) : null

  // Voice messages carry WeChat's own speech recognition when the OA has it
  // enabled — that text is the customer's words, so it drives the chatbot.
  const recognition = (message.Recognition ?? "").trim()
  const body = recognition || `[${mapped.kind}]`

  return {
    body,
    type: mapped.type,
    storedMedia: stored ? [{ type: mapped.kind, url: stored, media_id: mediaId }] : [],
    pipelineText: recognition,
  }
}

/** Download a WeChat asset by media id and re-host it; returns the public URL. */
async function downloadMedia(
  account: ChannelAccount,
  oa: WechatOa | null,
  mediaId: string,
  kind: string
): Promise<string | null> {
  if (!oa) return null
  try {
    const { bytes, contentType } = await oa.downloadMedia(mediaId)
    const key = `inbox-media/wechat/${account.id}/${Date.now()}_${randomUUID()}${extensionFor(kind, contentType)}`
    const stored = await storagePut(key, bytes, contentType)
    return stored.url
  } catch (err) {
    const detail =
      err instanceof WechatApiError ? `${err.code}: ${err.message}` : (err as Error).message
    console.warn(`[wechat-inbound] media download failed (${kind}):`, detail)
    return null
  }
}

function extensionFor(kind: string, contentType: string): string {
  const ct = (contentType ?? "").toLowerCase()
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg"
  if (ct.includes("png")) return ".png"
  if (ct.includes("gif")) return ".gif"
  if (ct.includes("mp4")) return ".mp4"
  if (ct.includes("amr")) return ".amr"
  if (ct.includes("mpeg") || ct.includes("mp3")) return ".mp3"
  if (kind === "image") return ".jpg"
  if (kind === "video") return ".mp4"
  // WeChat voice notes are AMR unless the OA opted into speex/mp3.
  if (kind === "audio") return ".amr"
  return ""
}
