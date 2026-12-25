import { randomUUID } from "crypto"
import type { ChannelAccount, Contact, Conversation, MessageType, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
// Admin-configured backend (Laravel: StorageManager), not the env-only disk.
import { put as storagePut } from "@/lib/storage-manager"
import { QUEUES, dispatch } from "@/lib/queue"
import { emitDomainEvent } from "@/lib/bus"
import { onInboundMessage } from "@/modules/inbox/services/inbound-pipeline"
import { logConversationCreated } from "@/modules/inbox/services/activity"
import { botFor, telegramMeta } from "./telegram-connect"
import {
  classifyMessage,
  contactIdentity,
  extensionFor,
  extensionFromPath,
} from "./inbound-mapping"
import type { TelegramMessage, TelegramUpdate, TelegramUser } from "./bot-api"

/**
 * Telegram INBOUND webhook processor — the Telegram sibling of `meta-inbound.ts`,
 * and it deliberately follows the same six steps so the inbox behaves identically
 * on every channel:
 *   1. resolve the ChannelAccount (done by the route, from the URL token),
 *   2. find-or-create the Contact keyed on the stable Telegram chat id,
 *   3. find-or-create the Conversation,
 *   4. persist the inbound Message (text + re-hosted media),
 *   5. broadcast realtime events to the inbox,
 *   6. run the inbound pipeline (AI chatbot reply / automation / webhook / notify).
 *
 * Differences from Meta worth knowing:
 *  - One delivery carries exactly ONE update, not an `entry[]` batch.
 *  - `update_id` is the dedup key, and it is unique per bot rather than global,
 *    so it is namespaced with the bot id.
 *  - Media arrives as a `file_id`, not a URL. `getFile` yields a path that stops
 *    working after about an hour AND embeds the bot token, so attachments are
 *    downloaded and re-hosted at receive time — the token must never end up in
 *    a stored URL.
 *  - There are no echoes: a message the business sends from another Telegram
 *    client is not delivered to the bot at all, so an inbox thread only shows
 *    what came through this install.
 */

export const TELEGRAM_INBOUND_JOB = "telegram-webhook"

/** Same retry profile as the Meta inbound job (tries = 5, 30 → 60 → 120 → 240 s). */
export const TELEGRAM_INBOUND_JOB_OPTS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 30_000 },
}

export interface TelegramJobData {
  channelAccountId: number
  update: TelegramUpdate
}

export type TelegramIntakeResult = "queued" | "processed-inline" | "failed"

/**
 * Hand a verified delivery to the `inbound` queue and let the route ack at once.
 * When Redis is unreachable the update is processed inline rather than lost;
 * "failed" tells the route to answer non-2xx so Telegram redelivers.
 */
export async function intakeTelegramWebhook(
  channelAccountId: number,
  update: TelegramUpdate
): Promise<TelegramIntakeResult> {
  try {
    await dispatch(
      QUEUES.inbound,
      TELEGRAM_INBOUND_JOB,
      { channelAccountId, update } as unknown as Record<string, unknown>,
      TELEGRAM_INBOUND_JOB_OPTS
    )
    return "queued"
  } catch (err) {
    console.error("[telegram-webhook] enqueue failed — processing inline:", (err as Error).message)
  }
  try {
    await processTelegramUpdate(channelAccountId, update)
    return "processed-inline"
  } catch (err) {
    console.error("[telegram-webhook] inline processing failed:", (err as Error).message)
    return "failed"
  }
}

// ── Idempotency ──────────────────────────────────────────────────────────────

/**
 * Reserve an update id. Returns true when it had already been processed (unique
 * violation) and must be skipped. Any other database error fails OPEN (process
 * rather than silently drop) — same contract as the Meta helper.
 */
async function alreadyProcessed(eventId: string): Promise<boolean> {
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider: "telegram", event_id: eventId.slice(0, 128), received_at: new Date() },
    })
    return false
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return true
    console.error("[telegram-inbound] idempotency DB error — processing anyway:", (err as Error).message)
    return false
  }
}

/** Release a reserved update so a retry is allowed to process it again. */
async function releaseEvent(eventId: string): Promise<void> {
  try {
    await prisma.inboundWebhookEvent.deleteMany({
      where: { provider: "telegram", event_id: eventId.slice(0, 128) },
    })
  } catch (err) {
    console.error("[telegram-inbound] idempotency release failed:", (err as Error).message)
  }
}

// ── Entry point ──────────────────────────────────────────────────────────────

/**
 * Process one Telegram update for one connected bot. Throws after releasing the
 * dedup row so BullMQ retries; a duplicate or uninteresting update returns
 * `{ processed: 0 }` instead.
 */
export async function processTelegramUpdate(
  channelAccountId: number,
  update: TelegramUpdate
): Promise<{ processed: number }> {
  const account = await prisma.channelAccount.findUnique({ where: { id: channelAccountId } })
  if (!account || account.channel !== "telegram") return { processed: 0 }

  const botId = String(telegramMeta(account).bot_id ?? account.business_account_id ?? account.id)
  const eventId = `${botId}:${update.update_id}`

  // `edited_message` is treated as a new inbound message: the contact said
  // something we have not seen, and a silent edit that the agent never reads is
  // worse than one extra bubble in the thread.
  const message = update.message ?? update.edited_message ?? update.channel_post
  const callback = update.callback_query

  if (!message && !callback) return { processed: 0 }

  let claimed = false
  try {
    if (await alreadyProcessed(eventId)) return { processed: 0 }
    claimed = true

    const handled = callback
      ? await handleCallbackQuery(account, callback)
      : await handleInbound(account, message as TelegramMessage)

    return { processed: handled ? 1 : 0 }
  } catch (err) {
    if (claimed) await releaseEvent(eventId)
    throw err
  }
}

// ── Inbound message ──────────────────────────────────────────────────────────

async function handleInbound(
  account: ChannelAccount,
  message: TelegramMessage
): Promise<boolean> {
  const chatId = message.chat?.id
  if (chatId == null) return false

  const contact = await resolveContact(account, message.chat, message.from)
  const { conversation, created } = await getOrCreateConversation(account, contact.id, String(chatId))
  // Conversation `created` hook — no actor: the contact started it.
  if (created) await logConversationCreated(conversation, null)

  const extracted = await extractMessage(account, message)

  const persisted = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel: "telegram",
      type: extracted.type,
      payload: extracted.payload as unknown as Prisma.InputJsonValue,
      body: extracted.body,
      status: "delivered",
      // Namespaced by chat: Telegram message ids restart per chat, so the bare
      // number would collide across contacts on the `provider_message_id` index.
      provider_message_id: `${chatId}:${message.message_id}`,
      sent_by: "human",
      sent_at: message.date ? new Date(message.date * 1000) : new Date(),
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

  await announce(account, conversation, contact, persisted, extracted)
  return true
}

/**
 * An inline-keyboard button press. Recorded as an inbound text message carrying
 * the button's `data`, so a chatbot's quick replies land in the thread and reach
 * the same auto-reply pipeline a typed message would. The callback is
 * acknowledged either way, otherwise Telegram shows the user a spinner for a
 * full minute.
 */
async function handleCallbackQuery(
  account: ChannelAccount,
  callback: NonNullable<TelegramUpdate["callback_query"]>
): Promise<boolean> {
  const bot = botFor(account)
  if (bot) {
    try {
      await bot.call("answerCallbackQuery", { callback_query_id: callback.id })
    } catch (err) {
      console.warn("[telegram-inbound] answerCallbackQuery failed:", (err as Error).message)
    }
  }

  const chat = callback.message?.chat
  const text = (callback.data ?? "").trim()
  if (!chat || text === "") return false

  const contact = await resolveContact(account, chat, callback.from)
  const { conversation, created } = await getOrCreateConversation(
    account,
    contact.id,
    String(chat.id)
  )
  if (created) await logConversationCreated(conversation, null)

  const payload = { callback_query: callback, telegram_kind: "callback_query" }
  const persisted = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel: "telegram",
      type: "text",
      // The Telegram types are structural interfaces, not index signatures, so
      // Prisma's InputJsonValue needs the widening cast.
      payload: payload as unknown as Prisma.InputJsonValue,
      body: text,
      status: "delivered",
      provider_message_id: `${chat.id}:cb:${callback.id}`,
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

  await announce(account, conversation, contact, persisted, { body: text, payload })
  return true
}

/**
 * Realtime fan-out + inbound pipeline. The message is already persisted, so
 * nothing in here may throw: a queue retry would store it a second time.
 */
async function announce(
  account: ChannelAccount,
  conversation: Conversation,
  contact: Contact,
  message: { id: number; type: string; sent_at: Date | null; created_at: Date },
  extracted: { body: string; payload: unknown }
): Promise<void> {
  const contactName =
    [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null

  try {
    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageReceived, {
      id: message.id,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      direction: "in",
      channel: "telegram",
      type: message.type,
      body: extracted.body,
      payload: extracted.payload,
      status: "delivered",
      sent_at: message.sent_at,
      created_at: message.created_at,
    })
    await broadcast(CHANNELS.workspace(account.workspace_id), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
    })

    await onInboundMessage({
      workspaceId: account.workspace_id,
      channelAccountId: account.id,
      channel: "telegram",
      conversationId: conversation.id,
      conversationUuid: conversation.uuid,
      contactId: contact.id,
      messageId: message.id,
      text: extracted.body,
      contactName,
    })
  } catch (err) {
    console.error("[telegram-inbound] post-persist step failed:", (err as Error).message)
  }
}

// ── Contact resolution ───────────────────────────────────────────────────────

/**
 * Find-or-create the contact for a Telegram chat, keyed on `telegram_chat_id` in
 * custom_fields so repeat messages map to ONE contact.
 *
 * The chat id is the key rather than the user id because the chat id is what a
 * send needs, and for a group the two differ (many users, one chat). Names are
 * backfilled only when the contact has none, so a manually edited contact is
 * never clobbered.
 */
async function resolveContact(
  account: ChannelAccount,
  chat: TelegramMessage["chat"],
  from: TelegramUser | undefined
): Promise<Contact> {
  const workspaceId = account.workspace_id
  const chatId = String(chat.id)
  const { firstName: first, lastName: last, username } = contactIdentity(chat, from)

  const existing = await prisma.contact.findFirst({
    where: {
      workspace_id: workspaceId,
      custom_fields: { path: "$.telegram_chat_id", equals: chatId },
    },
  })

  if (existing) {
    const cf = (existing.custom_fields ?? {}) as Record<string, unknown>
    const updates: Prisma.ContactUpdateInput = {}
    if (first && !existing.first_name) {
      updates.first_name = first
      updates.last_name = last
    }
    if (username && cf.telegram_username !== username) {
      updates.custom_fields = { ...cf, telegram_username: username } as Prisma.InputJsonValue
    }
    const contact =
      Object.keys(updates).length > 0
        ? await prisma.contact.update({ where: { id: existing.id }, data: updates })
        : existing
    await storeAvatar(account, contact, from?.id)
    return contact
  }

  const customFields: Record<string, unknown> = { telegram_chat_id: chatId }
  if (from?.id != null) customFields.telegram_user_id = String(from.id)
  if (username) customFields.telegram_username = username
  if (chat.type) customFields.telegram_chat_type = chat.type

  const contact = await prisma.contact.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      source: "telegram",
      first_name: first,
      last_name: last,
      custom_fields: customFields as Prisma.InputJsonValue,
    },
  })

  await emitDomainEvent("contact.created", {
    workspace_id: workspaceId,
    id: contact.id,
    name: [first, last].filter(Boolean).join(" ").trim() || null,
    phone: null,
    email: null,
    created_at: contact.created_at.toISOString(),
  })

  await storeAvatar(account, contact, from?.id)
  return contact
}

/**
 * Re-host the sender's Telegram profile photo, only when the contact has no
 * avatar yet. Downloaded rather than linked: a Telegram file URL contains the
 * bot token, so storing one would leak the credential into the contact row and
 * into every page that renders the avatar.
 */
async function storeAvatar(
  account: ChannelAccount,
  contact: Contact,
  userId: number | undefined
): Promise<void> {
  if (contact.avatar || userId == null) return
  const bot = botFor(account)
  if (!bot) return
  try {
    const fileId = await bot.profilePhotoFileId(userId)
    if (!fileId) return
    const file = await bot.downloadFile(fileId)
    if (!file) return
    const ext = extensionFor("image", file.contentType) || ".jpg"
    const stored = await storagePut(
      `contact-avatars/${contact.id}_${Date.now()}${ext}`,
      file.bytes,
      file.contentType
    )
    await prisma.contact.update({ where: { id: contact.id }, data: { avatar: stored.path } })
  } catch (err) {
    // Cosmetic; never break the inbound message for an avatar.
    console.warn("[telegram-inbound] avatar sync failed:", (err as Error).message)
  }
}

// ── Conversation resolution ──────────────────────────────────────────────────

/** Find-or-create the thread for (workspace, contact, channel account). */
async function getOrCreateConversation(
  account: ChannelAccount,
  contactId: number,
  chatId: string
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
      external_thread_id: chatId,
      status: "open",
      assigned_to: "bot",
      last_message_at: new Date(),
    },
  })
  return { conversation, created: true }
}

// ── Message body + media extraction ──────────────────────────────────────────

interface Extracted {
  body: string
  type: MessageType
  payload: Record<string, unknown>
}

/**
 * Classify the message (pure — see `inbound-mapping.ts`), then re-host any
 * attachment it carries. Telegram hands out a `file_id`, and the download path
 * `getFile` returns both expires after about an hour AND embeds the bot token,
 * so the bytes are fetched and stored here rather than linked.
 */
async function extractMessage(
  account: ChannelAccount,
  message: TelegramMessage
): Promise<Extracted> {
  const { body, type, payload, media } = classifyMessage(message)
  if (!media) return { body, type, payload }

  const stored = await downloadMedia(account, media.fileId, media.kind, message.message_id)
  if (stored) payload.stored_media = [stored]
  return { body, type, payload }
}

/**
 * Download a Telegram attachment and re-host it. Returns the same
 * `{ type, url, original_url }` shape meta-inbound writes, so the inbox bubble
 * needs no Telegram-specific branch. `original_url` is deliberately the opaque
 * `file_id` and not the download URL, which carries the bot token.
 */
async function downloadMedia(
  account: ChannelAccount,
  fileId: string,
  kind: string,
  messageId: number
): Promise<{ type: string; url: string; original_url: string } | null> {
  const bot = botFor(account)
  if (!bot) return null
  try {
    const file = await bot.downloadFile(fileId)
    if (!file) return null
    const ext = extensionFor(kind, file.contentType) || extensionFromPath(file.path)
    const key = `inbox-media/telegram/${messageId}_${randomUUID()}${ext}`
    const stored = await storagePut(key, file.bytes, file.contentType)
    return { type: kind, url: stored.url, original_url: fileId }
  } catch (err) {
    console.warn("[telegram-inbound] media download failed:", (err as Error).message)
    return null
  }
}
