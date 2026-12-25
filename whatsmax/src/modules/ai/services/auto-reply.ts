import type { Prisma, WhatsappAutoReply } from "@prisma/client"
import { prisma } from "@/lib/db"
import { tryRedis } from "@/lib/redis"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { logConversationChanges } from "@/modules/inbox/services/activity"
import { notifyUsers } from "@/lib/notifications"
import { getDriver } from "@/modules/inbox/services/channel-driver"
import { resolveRecipientAddress } from "@/modules/inbox/services/channel-registry"
import { runChatbot } from "./chatbot-runner"

/**
 * Inbound auto-reply pipeline — Next.js port of
 * app/Listeners/AutoReplyListener.php. Consumed by the `auto-reply` job on the
 * `ai` queue (dispatched from the inbound pipeline), so slow LLM calls never
 * block webhook intake.
 *
 * Order of precedence for an inbound message on a conversation still assigned
 * to the bot:
 *   1. Keyword / welcome / away auto-reply rules (WhatsappAutoReply).
 *   2. Handover-phrase detection → assign a human + notify the team.
 *   3. The channel account's linked AI chatbot (RAG reply), sent back out.
 * A conversation already assigned to a human is skipped entirely, and a
 * per-message Redis lock guarantees we never auto-reply twice for one inbound.
 */

/** Phrases that trigger AI-to-human handover (case-insensitive substring). */
const HANDOVER_PHRASES = [
  "talk to human",
  "talk to agent",
  "speak to agent",
  "speak to human",
  "human please",
  "real person",
  "live agent",
  "live support",
  "need a human",
  "connect me to",
  "transfer me",
]

export interface AutoReplyInput {
  workspaceId: number
  channelAccountId: number
  conversationId: number
  contactId: number
  messageId: number
  text: string
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export async function runAutoReply(input: AutoReplyInput): Promise<void> {
  const { messageId } = input

  // Deduplication: an atomic Redis lock ensures we never auto-reply twice for
  // the same inbound message (parallel webhook delivery / job retries). Redis
  // being unavailable is non-fatal — we proceed rather than drop the reply.
  const res = await tryRedis(
    (redis) => redis.set(`auto_reply_lock:${messageId}`, "1", "EX", 60, "NX"),
    "OK"
  )
  if (res !== "OK") return

  try {
    await process(input)
  } catch (err) {
    console.error("[auto-reply] unhandled exception", {
      messageId,
      error: (err as Error).message,
    })
  }
}

async function process(input: AutoReplyInput): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: input.conversationId },
    include: { channelAccount: true, contact: true },
  })
  if (!conversation || !conversation.channelAccount) return

  // Only the bot replies while it owns the conversation.
  if (conversation.assigned_to === "human") return

  const channelAccount = conversation.channelAccount
  const channel = String(channelAccount.channel)
  const body = input.text ?? ""

  // ── 1. Keyword / welcome / away auto-reply rules ──────────────────────────
  const rule = await findMatchingAutoReply(
    input.workspaceId,
    channelAccount.id,
    body,
    conversation.id,
    channel
  )
  if (rule) {
    await dispatchAutoReply(rule, conversation, channel)
    return
  }

  // ── 2. Handover phrase detection ──────────────────────────────────────────
  const lower = body.toLowerCase()
  if (HANDOVER_PHRASES.some((phrase) => lower.includes(phrase))) {
    await triggerHandover(conversation, "user_request")
    return
  }

  // ── 3. AI chatbot linked to this channel account ─────────────────────────
  // Nothing was said, so there is nothing to answer. Inbound events that are not
  // customer words reach here with an empty body (a WeChat subscribe, a menu
  // click): a welcome rule above should still fire for them, but asking the LLM
  // to reply to an empty turn produces a non-sequitur.
  if (!body.trim()) return

  const meta = (channelAccount.meta_json ?? {}) as Record<string, unknown>
  const chatbotId = Number(meta.ai_chatbot_id ?? 0)
  if (!chatbotId) return

  const chatbot = await prisma.aiChatbot.findUnique({ where: { id: chatbotId } })
  if (!chatbot || !chatbot.enabled) return
  if (chatbot.workspace_id !== conversation.workspace_id) return

  let reply: string | null = null
  try {
    reply = await runChatbot(chatbot, {
      workspaceId: conversation.workspace_id,
      message: body,
      conversationId: conversation.id,
      contactId: conversation.contact_id,
      excludeMessageId: input.messageId,
    })
  } catch (err) {
    console.error("[auto-reply] chatbot run failed", {
      messageId: input.messageId,
      chatbotId,
      error: (err as Error).message,
    })
    return
  }
  if (reply === null) return

  await sendBotMessage(conversation, channel, {
    type: "text",
    body: reply,
    payload: {},
  })
}

// ---------------------------------------------------------------------------
// Auto-reply rules
// ---------------------------------------------------------------------------

async function findMatchingAutoReply(
  workspaceId: number,
  channelAccountId: number,
  body: string,
  conversationId: number,
  channel: string
): Promise<WhatsappAutoReply | null> {
  // Global rules (no channel account) only apply to WhatsApp; other channels
  // require an explicit channel_account_id match.
  const channelFilter: Prisma.WhatsappAutoReplyWhereInput =
    channel === "whatsapp"
      ? { OR: [{ channel_account_id: null }, { channel_account_id: channelAccountId }] }
      : { channel_account_id: channelAccountId }

  const rules = await prisma.whatsappAutoReply.findMany({
    where: { workspace_id: workspaceId, enabled: true, ...channelFilter },
    orderBy: { priority: "asc" },
  })
  if (rules.length === 0) return null

  const messageCount = await prisma.message.count({
    where: { conversation_id: conversationId },
  })
  const isFirstMessage = messageCount === 1

  for (const rule of rules) {
    let matched = false
    switch (rule.trigger_type) {
      case "keyword":
        matched = matchesMessage(rule, body)
        break
      case "welcome":
        matched = isFirstMessage
        break
      case "away":
      case "out_of_hours":
        matched = isOutsideSchedule(rule.schedule_json)
        break
      default:
        matched = false
    }
    if (matched) return rule
  }
  return null
}

/** Port of WhatsappAutoReply::matchesMessage (keyword rules only). */
function matchesMessage(rule: WhatsappAutoReply, body: string): boolean {
  if (rule.trigger_type !== "keyword") return false
  const keywords = Array.isArray(rule.keywords) ? (rule.keywords as unknown[]) : []
  const lowerBody = body.toLowerCase()
  for (const raw of keywords) {
    const kw = typeof raw === "string" ? raw : String(raw ?? "")
    if (!kw) continue
    let match = false
    switch (rule.match_mode) {
      case "exact":
        match = lowerBody.trim() === kw.toLowerCase()
        break
      case "contains":
        match = lowerBody.includes(kw.toLowerCase())
        break
      case "regex":
        match = safeRegexMatch(kw, body)
        break
      default:
        match = false
    }
    if (match) return true
  }
  return false
}

/** Compile-then-test a user regex, returning false on invalid patterns. */
function safeRegexMatch(pattern: string, subject: string): boolean {
  if (pattern === "") return false
  try {
    return new RegExp(pattern, "i").test(subject)
  } catch {
    return false
  }
}

/**
 * True when the current time is OUTSIDE the business-hours window.
 * schedule_json: { days: [1-7 ISO], start: "HH:MM", end: "HH:MM", timezone }.
 * Port of AutoReplyListener::isOutsideSchedule.
 */
export function isOutsideSchedule(
  schedule: Prisma.JsonValue | null,
  at: Date = new Date()
): boolean {
  if (!schedule || typeof schedule !== "object" || Array.isArray(schedule)) return false
  const s = schedule as Record<string, unknown>

  const timezone = typeof s.timezone === "string" && s.timezone ? s.timezone : "UTC"
  const now = zonedNow(timezone, at)

  const allowedDays = Array.isArray(s.days)
    ? (s.days as unknown[]).map((d) => Number(d)).filter((d) => Number.isFinite(d))
    : [1, 2, 3, 4, 5]
  // JS getDay(): 0=Sun..6=Sat → ISO 1=Mon..7=Sun.
  const isoDay = now.day === 0 ? 7 : now.day
  if (!allowedDays.includes(isoDay)) return true

  const [sh, sm] = parseHm(typeof s.start === "string" ? s.start : "09:00", 9, 0)
  const [eh, em] = parseHm(typeof s.end === "string" ? s.end : "18:00", 18, 0)
  const startMinutes = sh * 60 + sm
  const endMinutes = eh * 60 + em
  const nowMinutes = now.hour * 60 + now.minute

  return nowMinutes < startMinutes || nowMinutes >= endMinutes
}

function parseHm(value: string, defH: number, defM: number): [number, number] {
  const parts = value.split(":")
  const h = Number(parts[0])
  const m = Number(parts[1])
  return [Number.isFinite(h) ? h : defH, Number.isFinite(m) ? m : defM]
}

/** Day/hour/minute in a given IANA timezone (falls back to local on error). */
function zonedNow(
  timezone: string,
  at: Date = new Date()
): { day: number; hour: number; minute: number } {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    const parts = fmt.formatToParts(at)
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    }
    const hour = Number(get("hour"))
    return {
      day: weekdayMap[get("weekday")] ?? at.getDay(),
      hour: hour === 24 ? 0 : hour,
      minute: Number(get("minute")),
    }
  } catch {
    const d = at
    return { day: d.getDay(), hour: d.getHours(), minute: d.getMinutes() }
  }
}

/** Build + send an auto-reply rule's configured response. */
async function dispatchAutoReply(
  rule: WhatsappAutoReply,
  conversation: ConversationWithRels,
  channel: string
): Promise<void> {
  const payload = (rule.payload_json ?? {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === "string" ? v : "")

  let type: string
  let body: string
  let msgPayload: Record<string, unknown>

  switch (rule.response_kind) {
    case "template":
      type = "template"
      body = str(payload.template_name)
      msgPayload = {
        template: {
          name: str(payload.template_name),
          language: str(payload.language) || "en",
          components: Array.isArray(payload.components) ? payload.components : [],
        },
      }
      break
    case "media":
      type = str(payload.media_type) || "image"
      body = str(payload.caption) || "(media)"
      msgPayload = payload
      break
    default:
      type = "text"
      body = str(payload.text)
      msgPayload = {}
  }

  if (type === "text" && !body) return

  await sendBotMessage(conversation, channel, { type, body, payload: msgPayload })
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

type ConversationWithRels = Prisma.ConversationGetPayload<{
  include: { channelAccount: true; contact: true }
}>

/**
 * Persist an outbound bot message, send it through the channel driver and
 * broadcast the realtime events — the equivalent of Message::create + driver
 * send + MessageSent in AutoReplyListener, matching inbox-service::sendReply.
 */
async function sendBotMessage(
  conversation: ConversationWithRels,
  channel: string,
  msg: { type: string; body: string; payload: Record<string, unknown> }
): Promise<void> {
  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel,
      type: msg.type as never,
      body: msg.body,
      payload: (msg.payload ?? {}) as never,
      status: "queued",
      sent_by: "bot",
      sent_at: new Date(),
    },
  })

  let status: "sent" | "failed" = "sent"
  let providerId: string | null = null
  let error: string | null = null

  try {
    if (!conversation.channelAccount) throw new Error("Conversation has no channel account.")
    const to = resolveRecipientAddress(channel, conversation, conversation.contact)
    providerId = await getDriver(channel).send({
      channelAccount: conversation.channelAccount,
      to,
      type: msg.type,
      body: msg.body,
      payload: msg.payload,
    })
  } catch (e) {
    status = "failed"
    error = (e as Error).message
    console.warn("[auto-reply] bot message send failed", {
      conversationId: conversation.id,
      channel,
      error,
    })
  }

  const updated = await prisma.message.update({
    where: { id: message.id },
    data: {
      status,
      provider_message_id: providerId,
      error_json: error ? ({ message: error } as never) : undefined,
    },
  })

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { last_message_at: new Date() },
  })

  await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, {
    id: updated.id,
    conversation_id: conversation.id,
    conversation_uuid: conversation.uuid,
    direction: updated.direction,
    type: updated.type,
    body: updated.body,
    status: updated.status,
    sent_at: updated.sent_at,
  })
  await broadcast(CHANNELS.workspace(conversation.workspace_id), EVENTS.conversationUpdated, {
    conversation_uuid: conversation.uuid,
  })
}

// ---------------------------------------------------------------------------
// Handover
// ---------------------------------------------------------------------------

/** Assign the conversation to a human and notify every workspace member. */
async function triggerHandover(
  conversation: ConversationWithRels,
  reason: string
): Promise<void> {
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { assigned_to: "human", handover_at: new Date() },
  })
  // Activity trail (Conversation::recordActivityChanges) — system actor.
  await logConversationChanges(conversation, { assigned_to: "human" }, null)

  await broadcast(CHANNELS.workspace(conversation.workspace_id), EVENTS.conversationUpdated, {
    conversation_uuid: conversation.uuid,
    assigned_to: "human",
  })

  const members = await prisma.user.findMany({
    where: { workspace_id: conversation.workspace_id },
    select: { id: true },
  })
  const userIds = members.map((m) => m.id)
  if (userIds.length === 0) return

  const contactName =
    [conversation.contact.first_name, conversation.contact.last_name]
      .filter(Boolean)
      .join(" ")
      .trim() ||
    conversation.contact.phone_e164 ||
    "A customer"

  await notifyUsers(
    userIds,
    "conversation_handover",
    {
      title: "Conversation needs a human",
      message: `${contactName} asked to talk to a person.`,
      reason,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      contact_id: conversation.contact_id,
      url: `/app/inbox/${conversation.uuid}`,
    },
    { push: true }
  )
}
