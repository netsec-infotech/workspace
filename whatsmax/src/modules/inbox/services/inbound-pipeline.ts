import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"
import { QUEUES, dispatch } from "@/lib/queue"
import { notifyUsers } from "@/lib/notifications"
import { tryRedis } from "@/lib/redis"

/**
 * Inbound-message pipeline — the Next.js equivalent of the Laravel
 * `MessageReceived` event + its listeners (AutoReplyListener,
 * AutomationTriggerListener, DispatchOutboundWebhookListener,
 * SendNewMessageNotification).
 *
 * Channel inbound handlers (WhatsApp `processWhatsappPayload`, Meta
 * Messenger/Instagram `processMetaPayload`) call `onInboundMessage` once per
 * persisted inbound message. Each step is isolated: a failure in one must not
 * break message persistence or the other steps.
 */

export interface InboundContext {
  workspaceId: number
  channelAccountId: number
  /** whatsapp | messenger | instagram | sms | email */
  channel: string
  conversationId: number
  conversationUuid: string
  contactId: number
  messageId: number
  /** Best-effort plain-text body used for keyword matching / chatbot input. */
  text: string
  contactName?: string | null
}

export async function onInboundMessage(ctx: InboundContext): Promise<void> {
  // 1. Domain event → outbound webhook fan-out + automation trigger enqueue.
  //    (emitDomainEvent already handles both; it never throws.)
  await emitDomainEvent("message.received", {
    workspace_id: ctx.workspaceId,
    channel_account_id: ctx.channelAccountId,
    channel: ctx.channel,
    conversation_id: ctx.conversationId,
    conversation_uuid: ctx.conversationUuid,
    contact_id: ctx.contactId,
    message_id: ctx.messageId,
    text: ctx.text,
    // Laravel-shaped automation context (AutomationTriggerListener::handleMessageReceived):
    // the engine reads message_body / message_channel for keyword triggers,
    // ask-question answers, {{context.message_body}} and AI nodes.
    message_body: ctx.text,
    message_channel: ctx.channel,
    direction: "in",
  })

  // 2. AI auto-reply / assigned chatbot (keyword / welcome / away rules +
  //    chatbot RAG reply). Runs on the `ai` queue so a slow LLM call never
  //    blocks webhook intake. Consumed by handlers/ai.ts → runAutoReply.
  try {
    await dispatch(QUEUES.ai, "auto-reply", {
      workspaceId: ctx.workspaceId,
      channelAccountId: ctx.channelAccountId,
      conversationId: ctx.conversationId,
      contactId: ctx.contactId,
      messageId: ctx.messageId,
      text: ctx.text,
    })
  } catch (err) {
    console.error("[inbound] auto-reply enqueue failed:", err)
  }

  // 3. Notify workspace agents of the new inbound message (DB + web push).
  try {
    await notifyNewMessage(ctx)
  } catch (err) {
    console.error("[inbound] new-message notify failed:", err)
  }
}

/**
 * 60-second per-message guard (SendNewMessageNotification: Cache::add
 * "notif_new_msg:{id}"). Redis `SET NX EX`; when Redis is unreachable the
 * process-local map still stops a double notify inside one worker.
 */
const localDedupe = new Map<number, number>()

async function firstNotifyFor(messageId: number): Promise<boolean> {
  const now = Date.now()
  for (const [id, at] of localDedupe) if (now - at > 60_000) localDedupe.delete(id)
  if (localDedupe.has(messageId)) return false
  localDedupe.set(messageId, now)

  const result = await tryRedis<string | null>(
    (redis) => redis.set(`notif_new_msg:${messageId}`, "1", "EX", 60, "NX"),
    "OK"
  )
  return result === "OK"
}

/**
 * Mirror of SendNewMessageNotification: the assigned agent when the
 * conversation is assigned, otherwise every member of the workspace.
 */
async function notifyNewMessage(ctx: InboundContext): Promise<void> {
  if (!(await firstNotifyFor(ctx.messageId))) return

  const conversation = await prisma.conversation.findUnique({
    where: { id: ctx.conversationId },
    select: { assigned_user_id: true },
  })

  let userIds: number[]
  if (conversation?.assigned_user_id) {
    userIds = [conversation.assigned_user_id]
  } else {
    const members = await prisma.user.findMany({
      where: { workspace_id: ctx.workspaceId },
      select: { id: true },
    })
    userIds = members.map((m) => m.id)
  }
  if (userIds.length === 0) return

  const preview = ctx.text.length > 120 ? `${ctx.text.slice(0, 117)}…` : ctx.text
  await notifyUsers(
    userIds,
    "new_message",
    {
      title: ctx.contactName || "New message",
      message: preview,
      conversation_id: ctx.conversationId,
      conversation_uuid: ctx.conversationUuid,
      contact_id: ctx.contactId,
      // route('client.inbox.show', $conversation)
      url: `/app/inbox/${ctx.conversationUuid}`,
    },
    { push: true }
  )
}
