import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { broadcast, broadcastConversationAssigned, CHANNELS, EVENTS } from "@/lib/pusher"
import { notFound, HttpError } from "@/lib/api"
import { notifyUsers } from "@/lib/notifications"
import { getDriver } from "./channel-driver"
import { channelCap, resolveRecipientAddress } from "./channel-registry"
import { logConversationChanges, logConversationCreated } from "./activity"

export interface InboxFilters {
  folder?: string
  channel?: string
  account_id?: number
  label?: number
}

export function buildConversationWhere(
  workspaceId: number,
  filters: InboxFilters,
  userId: number
): Prisma.ConversationWhereInput {
  const where: Prisma.ConversationWhereInput = { workspace_id: workspaceId }

  // Mirrors InboxController@index: every folder except resolved / snoozed
  // shows `status = open` only.
  switch (filters.folder) {
    case "mine":
      where.assigned_user_id = userId
      where.status = "open"
      break
    case "unassigned":
      where.assigned_user_id = null
      where.status = "open"
      break
    case "resolved":
      where.status = "resolved"
      break
    case "snoozed":
      where.status = "snoozed"
      break
    default:
      where.status = "open"
  }

  if (filters.channel) where.channelAccount = { channel: filters.channel as never }
  if (filters.account_id) where.channel_account_id = filters.account_id
  if (filters.label) where.labels = { some: { label_id: filters.label } }

  return where
}

export async function listConversations(
  workspaceId: number,
  filters: InboxFilters,
  userId: number,
  page = 1,
  perPage = 30
) {
  const where = buildConversationWhere(workspaceId, filters, userId)
  const [total, data] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: {
        contact: true,
        channelAccount: true,
        labels: { include: { label: true } },
        messages: { orderBy: { id: "desc" }, take: 1 },
      },
      orderBy: { last_message_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])
  return { data, total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) }
}

export async function getConversation(workspaceId: number, uuid: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { uuid, workspace_id: workspaceId },
    include: {
      contact: true,
      channelAccount: true,
      labels: { include: { label: true } },
    },
  })
  if (!conversation) throw notFound("Conversation not found.")
  return conversation
}

/**
 * WhatsApp 24-hour customer-service window: open while the latest inbound
 * message from this contact (same workspace) is less than 24h old. Port of
 * Conversation::isWhatsappWindowOpen — channels without a session window
 * (everything but the Meta Cloud API WhatsApp channel) are always open, per
 * `requiresSessionWindow` in the channel registry.
 */
export async function isWhatsappWindowOpen(conversation: {
  workspace_id: number
  contact_id: number
  channelAccount?: { channel: string } | null
}): Promise<boolean> {
  const channel = conversation.channelAccount?.channel
  if (!channelCap(channel)?.requiresSessionWindow) return true

  const latestInbound = await prisma.message.findFirst({
    where: {
      direction: "in",
      channel,
      conversation: {
        workspace_id: conversation.workspace_id,
        contact_id: conversation.contact_id,
      },
    },
    orderBy: { sent_at: "desc" },
    select: { sent_at: true },
  })

  if (!latestInbound?.sent_at) return false
  return Date.now() - latestInbound.sent_at.getTime() < 24 * 60 * 60 * 1000
}

/** Messages per page in the thread (newest first, paged upwards). */
export const THREAD_PAGE_SIZE = 50

/**
 * One page of a conversation's messages, returned oldest → newest for display.
 * Without `beforeId` this is the NEWEST page; `beforeId` pages upwards
 * (load-more / infinite scroll). Laravel loads the whole thread at once
 * (InboxController@show) — paging keeps long threads cheap while still opening
 * on the most recent messages.
 */
export async function getMessagesPage(
  conversationId: number,
  opts: { beforeId?: number | null; afterId?: number | null; limit?: number } = {}
) {
  const limit = Math.min(Math.max(opts.limit ?? THREAD_PAGE_SIZE, 1), 200)

  // Poll mode (realtime off): everything newer than the last seen id.
  if (opts.afterId) {
    const rows = await prisma.message.findMany({
      where: { conversation_id: conversationId, id: { gt: opts.afterId } },
      orderBy: { id: "asc" },
      take: limit,
    })
    return { messages: rows, hasMore: false }
  }

  const rows = await prisma.message.findMany({
    where: {
      conversation_id: conversationId,
      ...(opts.beforeId ? { id: { lt: opts.beforeId } } : {}),
    },
    orderBy: { id: "desc" },
    take: limit + 1,
  })
  const hasMore = rows.length > limit
  return { messages: rows.slice(0, limit).reverse(), hasMore }
}

export async function getThread(workspaceId: number, uuid: string) {
  const conversation = await getConversation(workspaceId, uuid)
  const { messages, hasMore } = await getMessagesPage(conversation.id)
  if (conversation.unread_count > 0) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { unread_count: 0 },
    })
  }

  const channel = conversation.channelAccount?.channel ?? null

  // Show-page extras (port of InboxController@show): session window flag, team
  // members for assignment, approved templates for the picker, Orders tab flag.
  const [windowOpen, memberships, whatsappTemplates, storeCount] = await Promise.all([
    isWhatsappWindowOpen(conversation),
    prisma.workspaceUser.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { user: { name: "asc" } },
      select: { user: { select: { id: true, name: true, email: true } } },
    }),
    channelCap(channel)?.supportsTemplates
      ? prisma.whatsappTemplate.findMany({
          where: { workspace_id: workspaceId, status: "APPROVED" },
          orderBy: { name: "asc" },
          select: { id: true, name: true, language: true, components: true },
        })
      : Promise.resolve([]),
    prisma.ecommerceStore.count({ where: { workspace_id: workspaceId, status: "connected" } }),
  ])

  return {
    conversation: { ...conversation, is_whatsapp_window_open: windowOpen },
    messages,
    hasMoreMessages: hasMore,
    teamMembers: memberships.map((m) => m.user),
    whatsappTemplates,
    hasEcommerceStore: storeCount > 0,
  }
}

export interface ReplyInput {
  body?: string | null
  type?: string
  payload?: unknown
}

export async function sendReply(
  workspaceId: number,
  uuid: string,
  userId: number,
  input: ReplyInput
) {
  const conversation = await getConversation(workspaceId, uuid)
  const channel = conversation.channelAccount?.channel ?? "whatsapp"
  const type = input.type ?? "text"

  // Require body for plain text messages (mirrors InboxController@reply).
  if (type === "text" && !(input.body ?? "").trim()) {
    throw new HttpError(422, "Message body is required.")
  }

  // Enforce the WhatsApp 24h customer-service window — approved templates
  // bypass the restriction (mirrors InboxController@reply).
  if (
    channelCap(conversation.channelAccount?.channel)?.requiresSessionWindow &&
    type !== "template" &&
    !(await isWhatsappWindowOpen(conversation))
  ) {
    throw new HttpError(
      422,
      "WhatsApp 24-hour session is closed. Use an approved template to re-engage this contact."
    )
  }

  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel,
      type: type as never,
      body: input.body ?? null,
      payload: (input.payload ?? undefined) as never,
      status: "queued",
      sent_by: "human",
      user_id: userId,
      sent_at: new Date(),
    },
  })

  let status: "sent" | "failed" = "sent"
  let providerId: string | null = null
  let error: string | null = null

  try {
    if (!conversation.channelAccount) throw new Error("This conversation has no channel.")
    const to = resolveRecipientAddress(channel, conversation, conversation.contact)
    providerId = await getDriver(channel).send({
      channelAccount: conversation.channelAccount,
      to,
      type,
      body: input.body ?? "",
      payload: input.payload,
    })
  } catch (e) {
    status = "failed"
    error = (e as Error).message
  }

  const updated = await prisma.message.update({
    where: { id: message.id },
    data: {
      status,
      provider_message_id: providerId,
      error_json: error ? ({ message: error } as never) : undefined,
    },
  })

  const convoData: Prisma.ConversationUpdateInput = { last_message_at: new Date() }
  if (!conversation.first_response_at && conversation.last_inbound_at) {
    convoData.first_response_at = new Date()
  }
  await prisma.conversation.update({ where: { id: conversation.id }, data: convoData })

  await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, {
    id: updated.id,
    conversation_id: conversation.id,
    conversation_uuid: conversation.uuid,
    direction: updated.direction,
    channel: updated.channel,
    type: updated.type,
    body: updated.body,
    payload: updated.payload ?? null,
    status: updated.status,
    sent_at: updated.sent_at,
    created_at: updated.created_at,
  })
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: conversation.uuid,
  })

  return { message: updated, error }
}

export async function startConversation(
  workspaceId: number,
  userId: number,
  input: { contact_id: number; channel_account_id: number; body?: string | null }
) {
  const [contact, account] = await Promise.all([
    prisma.contact.findFirst({ where: { id: input.contact_id, workspace_id: workspaceId } }),
    prisma.channelAccount.findFirst({
      where: { id: input.channel_account_id, workspace_id: workspaceId },
    }),
  ])
  if (!contact || !account) throw notFound("Contact or channel not found.")

  let conversation = await prisma.conversation.findFirst({
    where: {
      workspace_id: workspaceId,
      contact_id: contact.id,
      channel_account_id: account.id,
      // Reuse an OPEN conversation only (InboxController@start).
      status: "open",
    },
    orderBy: { last_message_at: "desc" },
  })

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        contact_id: contact.id,
        channel_account_id: account.id,
        status: "open",
        assigned_to: "human",
        assigned_user_id: userId,
        last_message_at: new Date(),
      },
    })
    await logConversationCreated(conversation, userId)
  }

  if (input.body) {
    await sendReply(workspaceId, conversation.uuid, userId, { body: input.body, type: "text" })
  }
  return conversation
}

function contactLabel(contact: {
  first_name?: string | null
  last_name?: string | null
  phone_e164?: string | null
}): string {
  const full = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim()
  return full || contact.phone_e164 || "Unknown"
}

/** Laravel's "workspace members": User::where('workspace_id', …). */
async function workspaceMemberIds(workspaceId: number): Promise<number[]> {
  const members = await prisma.user.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true },
  })
  return members.map((m) => m.id)
}

export async function assignConversation(
  workspaceId: number,
  uuid: string,
  assigneeId: number | null,
  actorId: number | null = null
) {
  const conversation = await getConversation(workspaceId, uuid)
  let assignee = null
  if (assigneeId) {
    // The assignee must belong to this workspace — an unscoped lookup would let
    // one tenant park a conversation on another tenant's user and read their
    // name back out of the response (mirrors Laravel's exists:users scoped rule).
    assignee = await prisma.user.findFirst({
      where: {
        id: assigneeId,
        OR: [
          { workspace_id: workspaceId },
          { workspaceMemberships: { some: { workspace_id: workspaceId } } },
          { ownedWorkspaces: { some: { id: workspaceId } } },
        ],
      },
    })
    if (!assignee) throw notFound("Assignee is not a member of this workspace.")
  }

  // Only `assigned_user_id` changes (InboxController@assign). Bot/human mode is
  // a separate switch (handover) — flipping it here would silence the chatbot
  // every time a conversation is assigned or unassigned.
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { assigned_user_id: assigneeId },
  })
  await logConversationChanges(conversation, { assigned_user_id: assigneeId }, actorId)

  const assignedTo = assignee ? { id: assignee.id, name: assignee.name } : null
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: uuid,
    assigned_to: assignedTo,
  })
  await broadcastConversationAssigned(conversation, assignedTo)

  // SendConversationAssignedNotification → ConversationAssignedNotification
  // (database + broadcast + push), to the assignee only.
  if (assignee) {
    const actor = actorId
      ? await prisma.user.findUnique({ where: { id: actorId }, select: { name: true } })
      : null
    const contactName = contactLabel(conversation.contact)
    try {
      await notifyUsers(
        [assignee.id],
        "conversation_assigned",
        {
          title: "Conversation assigned to you",
          message: `${actor?.name ?? "Someone"} assigned a conversation with ${contactName}`,
          conversation_id: conversation.id,
          conversation_uuid: conversation.uuid,
          assigned_by: actor?.name ?? null,
          contact_name: contactName,
          url: `/app/inbox/${conversation.uuid}`,
        },
        { push: true }
      )
    } catch (err) {
      console.error("[inbox] conversation_assigned notify failed:", err)
    }
  }
  return assignee
}

export async function updateConversationStatus(
  workspaceId: number,
  uuid: string,
  status: "open" | "pending" | "resolved" | "snoozed",
  actorId: number | null = null
) {
  const conversation = await getConversation(workspaceId, uuid)
  const data: Prisma.ConversationUpdateInput = { status }
  if (status === "resolved" && !conversation.resolved_at) data.resolved_at = new Date()
  await prisma.conversation.update({ where: { id: conversation.id }, data })
  await logConversationChanges(conversation, { status }, actorId)
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: uuid,
    status,
  })
}

export async function handoverConversation(
  workspaceId: number,
  uuid: string,
  mode: "human" | "bot",
  actorId: number | null = null
) {
  const conversation = await getConversation(workspaceId, uuid)
  // `handover_at` marks the FIRST handover — never overwritten (InboxController@handover).
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      assigned_to: mode,
      ...(mode === "human" && !conversation.handover_at ? { handover_at: new Date() } : {}),
    },
  })
  await logConversationChanges(conversation, { assigned_to: mode }, actorId)
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: uuid,
    assigned_to: mode,
  })

  // Manual take-over notifies every workspace member
  // (ConversationHandoverNotification($conversation, 'manual')).
  if (mode === "human") {
    try {
      const contactName = contactLabel(conversation.contact)
      await notifyUsers(
        await workspaceMemberIds(workspaceId),
        "handover",
        {
          title: "AI handover — action needed",
          message: `Conversation with ${contactName} needs human attention`,
          reason: "manual",
          conversation_id: conversation.id,
          conversation_uuid: conversation.uuid,
          contact_name: contactName,
          url: `/app/inbox/${conversation.uuid}`,
        },
        { push: true }
      )
    } catch (err) {
      console.error("[inbox] handover notify failed:", err)
    }
  }
  return mode
}
