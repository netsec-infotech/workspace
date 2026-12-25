import type { User } from "@prisma/client"
import { isDemo, maskName, maskPhone, maskEmail, maskText } from "@/lib/demo"
import { avatarUrl } from "@/modules/shared/services/contact-service"
import { env } from "@/lib/env"
import { iso } from "./resources"

/**
 * Serialization helpers for the mobile agent API (/api/v1/auth + /api/v1/mobile),
 * porting MobileAuthController / MobileConversationController / MobileInboxController.
 */

/**
 * User::avatarUrl() — external URLs pass through, stored keys resolve through
 * the admin-configured storage backend. Laravel's `Storage::url()` yields an
 * absolute URL (the public disk is rooted at APP_URL), and the Flutter client
 * loads the value directly, so a disk-relative path is made absolute here.
 */
export async function userAvatarUrl(avatar: string | null | undefined): Promise<string | null> {
  const url = await avatarUrl(avatar)
  if (!url) return null
  if (/^https?:\/\//i.test(url)) return url
  return new URL(url, env.appUrl).toString()
}

/** MobileAuthController::userPayload() — pass `workspace` for `withWorkspace: true`. */
export async function userPayload(user: User, workspace?: { id: number; name: string } | null) {
  const payload: Record<string, unknown> = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    workspace_id: user.workspace_id,
    current_workspace_id: user.workspace_id,
    avatar: await userAvatarUrl(user.avatar),
    demo_mode: isDemo(),
  }
  if (workspace !== undefined) {
    payload.workspace = workspace ? { id: workspace.id, name: workspace.name } : null
  }
  return payload
}

type ContactLite = {
  id: number
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
  avatar: string | null
} | null

type MessageLite = {
  id: number
  conversation_id: number
  direction: string
  channel: string
  type: string
  body: string | null
  payload: unknown
  status: string
  sent_by: string
  sent_at: Date | null
  created_at: Date
}

export function formatMessage(m: MessageLite) {
  return {
    id: m.id,
    conversation_id: m.conversation_id,
    direction: m.direction,
    channel: m.channel,
    type: m.type,
    body: isDemo() ? maskText(m.body) : m.body,
    payload: m.payload,
    status: m.status,
    sent_by: m.sent_by,
    sent_at: iso(m.sent_at),
    created_at: iso(m.created_at),
  }
}

async function contactBlock(contact: ContactLite) {
  if (!contact) return null
  const demo = isDemo()
  const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null
  return {
    id: contact.id,
    name: demo ? maskName(fullName) : fullName,
    phone: demo ? maskPhone(contact.phone_e164) : contact.phone_e164,
    email: demo ? maskEmail(contact.email) : contact.email,
    avatar: demo ? null : await avatarUrl(contact.avatar),
  }
}

type ConversationFull = {
  id: number
  uuid: string
  status: string
  channel_account_id: number | null
  unread_count: number
  last_message_at: Date | null
  assigned_user_id: number | null
  assigned_to?: string
  handover_at?: Date | null
  resolved_at?: Date | null
  created_at?: Date
  contact?: ContactLite
  channelAccount?: { id: number; channel: string; display_name: string } | null
  labels?: { label: { id: number; name: string; color: string } }[]
  assignedUser?: { id: number; name: string; avatar?: string | null } | null
  messages?: MessageLite[]
  is_whatsapp_window_open?: boolean
}

export async function formatConversation(c: ConversationFull, detail = false) {
  const lastMessage = c.messages && c.messages.length ? c.messages[0] : null
  const data: Record<string, unknown> = {
    id: c.id,
    uuid: c.uuid,
    status: c.status,
    channel: c.channelAccount?.channel ?? null,
    channel_account_id: c.channel_account_id,
    unread_count: Number(c.unread_count),
    last_message_at: iso(c.last_message_at),
    assigned_user_id: c.assigned_user_id,
    contact: await contactBlock(c.contact ?? null),
    channel_account: c.channelAccount
      ? { id: c.channelAccount.id, channel: c.channelAccount.channel, display_name: c.channelAccount.display_name }
      : null,
    labels: (c.labels ?? []).map((l) => ({ id: l.label.id, name: l.label.name, color: l.label.color })),
    last_message: lastMessage ? formatMessage(lastMessage) : null,
  }

  if (detail) {
    data.is_whatsapp_window_open = c.is_whatsapp_window_open ?? true
    // Laravel exposes the raw `avatar` column here; the port resolves it to a
    // URL so the app can actually render it (external URLs pass through).
    data.assigned_user = c.assignedUser
      ? {
          id: c.assignedUser.id,
          name: c.assignedUser.name,
          avatar: await userAvatarUrl(c.assignedUser.avatar),
        }
      : null
    data.assigned_to = c.assigned_to ?? null
    data.handover_at = iso(c.handover_at ?? null)
    data.resolved_at = iso(c.resolved_at ?? null)
    data.created_at = iso(c.created_at ?? null)
  }

  return data
}
