import { isDemo, maskPhone, maskEmail, maskName, maskText, maskArrayValues } from "@/lib/demo"
import { avatarUrl } from "@/modules/shared/services/contact-service"

/**
 * JSON serializers for the public /api/v1 surface — port of the Laravel
 * App\Http\Resources\Api\V1\* resources (Contact/Segment/Campaign/
 * CampaignRecipient/Conversation/Message), including demo-mode PII masking.
 */

/**
 * Carbon `toIso8601String()`: second precision with a numeric offset
 * (`2026-01-15T10:30:00+00:00`), not JS's `.000Z`. The API reports UTC.
 */
export function iso(d: Date | string | null | undefined): string | null {
  if (!d) return null
  const date = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().replace(/\.\d{3}Z$/, "+00:00")
}

/**
 * Eloquent's default model date serialisation (`Y-m-d\TH:i:s.u\Z`), used where
 * Laravel returns raw models instead of a Resource (audit-log, notifications).
 */
export function eloquentDate(d: Date | null | undefined): string | null {
  return d ? d.toISOString().replace(/Z$/, "000Z") : null
}

/**
 * @deprecated flat meta kept for callers outside the Resource contract. List
 * endpoints use `resourceCollection()` / `paginatorArray()` from `./pagination`.
 */
export function paginationMeta(page: number, perPage: number, total: number) {
  return {
    current_page: page,
    per_page: perPage,
    total,
    last_page: Math.max(1, Math.ceil(total / perPage)),
  }
}

type ContactRow = {
  id: number
  uuid: string
  phone_e164: string | null
  email: string | null
  first_name: string | null
  last_name: string | null
  country: string | null
  language: string | null
  opt_in_whatsapp: boolean
  opt_in_sms: boolean
  opt_in_email: boolean
  custom_fields: unknown
  avatar: string | null
  workspace_id: number
  source: string | null
  last_seen_at: Date | null
  created_at: Date
  updated_at: Date
  tagPivots?: { tag: { name: string } }[]
}

export async function serializeContact(c: ContactRow) {
  const demo = isDemo()
  const fullName = [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || null
  return {
    id: c.id,
    uuid: c.uuid,
    phone_e164: demo ? maskPhone(c.phone_e164) : c.phone_e164,
    email: demo ? maskEmail(c.email) : c.email,
    first_name: demo ? maskName(c.first_name) : c.first_name,
    last_name: demo ? maskName(c.last_name) : c.last_name,
    full_name: demo ? maskName(fullName) : fullName,
    country: c.country,
    language: c.language,
    opt_in_whatsapp: !!c.opt_in_whatsapp,
    opt_in_sms: !!c.opt_in_sms,
    opt_in_email: !!c.opt_in_email,
    custom_fields: demo ? maskArrayValues(c.custom_fields ?? {}) : (c.custom_fields ?? {}),
    tags: c.tagPivots ? c.tagPivots.map((p) => p.tag.name) : undefined,
    avatar_url: demo ? null : await avatarUrl(c.avatar),
    workspace_id: c.workspace_id,
    source: c.source,
    last_seen_at: iso(c.last_seen_at),
    created_at: iso(c.created_at),
    updated_at: iso(c.updated_at),
  }
}

export function serializeSegment(s: {
  id: number
  name: string
  type: string
  rules_json: unknown
  contact_count: number
  workspace_id: number
  created_at: Date
  updated_at: Date
}) {
  return {
    id: s.id,
    name: s.name,
    type: s.type,
    rules: s.rules_json ?? [],
    contact_count: Number(s.contact_count),
    workspace_id: s.workspace_id,
    created_at: iso(s.created_at),
    updated_at: iso(s.updated_at),
  }
}

export function serializeCampaign(c: {
  id: number
  name: string
  channel: string
  status: string
  audience_type: string
  audience_ref: string | null
  template_ref: unknown
  schedule_at: Date | null
  timezone: string | null
  workspace_id: number
  totals_json: unknown
  created_at: Date
  updated_at: Date
}) {
  const t = (c.totals_json ?? {}) as Record<string, unknown>
  const n = (k: string) => Number(t[k] ?? 0) || 0
  return {
    id: c.id,
    name: c.name,
    channel: c.channel,
    status: c.status,
    audience_type: c.audience_type,
    audience_ref: c.audience_ref,
    template_ref: c.template_ref,
    schedule_at: iso(c.schedule_at),
    timezone: c.timezone,
    workspace_id: c.workspace_id,
    stats: {
      total: n("total"),
      queued: n("queued"),
      sent: n("sent"),
      delivered: n("delivered"),
      read: n("read"),
      failed: n("failed"),
    },
    created_at: iso(c.created_at),
    updated_at: iso(c.updated_at),
  }
}

export function serializeCampaignRecipient(r: {
  id: number
  campaign_id: number
  contact_id: number
  status: string
  provider_message_id: string | null
  failed_reason: string | null
  sent_at: Date | null
}) {
  return {
    id: r.id,
    campaign_id: r.campaign_id,
    contact_id: r.contact_id,
    status: r.status,
    provider_message_id: r.provider_message_id,
    error_message: r.failed_reason,
    sent_at: iso(r.sent_at),
  }
}

export function serializeConversation(c: {
  id: number
  channel_account_id: number | null
  contact_id: number
  status: string
  assigned_user_id: number | null
  unread_count: number
  last_message_at: Date | null
  workspace_id: number
  created_at: Date
  channelAccount?: { channel: string } | null
}) {
  return {
    id: c.id,
    channel: c.channelAccount?.channel ?? null,
    channel_account_id: c.channel_account_id,
    contact_id: c.contact_id,
    status: c.status,
    assigned_user_id: c.assigned_user_id,
    unread_count: Number(c.unread_count),
    last_message_at: iso(c.last_message_at),
    workspace_id: c.workspace_id,
    created_at: iso(c.created_at),
  }
}

export function serializeMessage(m: {
  id: number
  conversation_id: number
  direction: string
  channel: string
  type: string
  body: string | null
  status: string
  provider_message_id: string | null
  sent_by: string
  sent_at: Date | null
  created_at: Date
}) {
  return {
    id: m.id,
    conversation_id: m.conversation_id,
    direction: m.direction,
    channel: m.channel,
    type: m.type,
    body: isDemo() ? maskText(m.body) : m.body,
    status: m.status,
    provider_message_id: m.provider_message_id,
    sent_by: m.sent_by,
    sent_at: iso(m.sent_at),
    created_at: iso(m.created_at),
  }
}
