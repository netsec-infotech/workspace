/**
 * Per-recipient campaign send — port of SendCampaignMessageJob.
 *
 * Sends one message for a campaign to one contact, records the outcome on the
 * campaign_recipients row (sent/failed, provider_message_id, tracking tokens),
 * mirrors the send into the inbox, and meters usage. Provider failures are
 * caught and recorded as `failed`; unexpected errors bubble up so the queue
 * can retry.
 */

import { createHash, randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { randomToken, decrypt } from "@/lib/crypto"
import { sendMail, type MailMessage, type SmtpOverride } from "@/lib/mailer"
import { trackUsage } from "@/lib/usage"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { tryRedis } from "@/lib/redis"
import { logConversationCreated } from "@/modules/inbox/services/activity"
import { renderText, renderTemplateComponents } from "./personalizer"
import { resolveWorkspaceSmsDriver } from "./sms-manager"
import { buildTemplateDefinition, summariseTemplate } from "./template-slots"
import {
  injectOpenPixel,
  injectUnsubscribeFooter,
  listUnsubscribeHeaders,
  unsubscribeUrl,
  wrapLinksForClickTracking,
} from "./email-tracking"

type P = Record<string, unknown>

interface SentResult {
  id: string
  body: string
  type: "text" | "template"
  payload: P
}

const HALT_STATUSES = new Set(["paused", "failed", "completed"])

/** Send one campaign message. Returns true on success, false on recorded failure. */
export async function sendCampaignMessage(campaignId: number, contactId: number): Promise<boolean> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  const contact = await prisma.contact.findUnique({ where: { id: contactId } })
  if (!campaign || !contact) return false

  // Soft-stop on paused / cancelled / completed campaigns.
  if (HALT_STATUSES.has(campaign.status)) return false

  const recipient = await prisma.campaignRecipient.findUnique({
    where: { campaign_id_contact_id: { campaign_id: campaignId, contact_id: contactId } },
  })

  const channel = campaign.channel as "whatsapp" | "sms" | "email"

  // Pre-flight opt-in check (defence in depth).
  if (isOptedOut(channel, contact)) {
    if (recipient) {
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: { status: "failed", failed_reason: "opted_out", opted_out_at: new Date() },
      })
    }
    return false
  }

  const trackingToken = channel === "email" ? randomToken(24).slice(0, 32) : null
  const unsubscribeToken = channel === "email" ? randomToken(24).slice(0, 32) : null

  try {
    let sent: SentResult
    if (channel === "whatsapp") {
      sent = await sendWhatsApp(campaign, contact)
    } else if (channel === "sms") {
      sent = await sendSms(campaign, contact)
    } else {
      sent = await sendEmail(campaign, contact, trackingToken, unsubscribeToken)
    }

    if (recipient) {
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "sent",
          provider_message_id: sent.id || null,
          sent_at: new Date(),
          failed_reason: null,
          ...(trackingToken ? { tracking_token: trackingToken } : {}),
          ...(unsubscribeToken ? { unsubscribe_token: unsubscribeToken } : {}),
        },
      })
    }

    await syncToInbox(campaign, contact, sent)

    await trackUsage(campaign.workspace_id, `messages_${channel}`)
    if (channel === "whatsapp") await trackUsage(campaign.workspace_id, "whatsapp_messages")

    return true
  } catch (e) {
    const reason = (e as Error).message?.slice(0, 512) || "Delivery failed"
    if (recipient) {
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: { status: "failed", failed_reason: reason },
      })
    }
    console.warn("[campaign.message.failed]", {
      campaign_id: campaignId,
      contact_id: contactId,
      channel,
      error: reason,
    })
    return false
  }
}

function isOptedOut(
  channel: "whatsapp" | "sms" | "email",
  contact: { opt_in_whatsapp: boolean; opt_in_sms: boolean; opt_in_email: boolean; phone_e164: string | null; email: string | null }
): boolean {
  switch (channel) {
    case "whatsapp":
      return !contact.opt_in_whatsapp || !contact.phone_e164
    case "sms":
      return !contact.opt_in_sms || !contact.phone_e164
    case "email":
      return !contact.opt_in_email || !contact.email
    default:
      return true
  }
}

// ── WhatsApp ──────────────────────────────────────────────────────────────
async function sendWhatsApp(
  campaign: { workspace_id: number; whatsapp_phone_number_id: string | null; template_ref: unknown },
  contact: { phone_e164: string | null; first_name: string | null; last_name: string | null; email: string | null; country: string | null; language: string | null; custom_fields: unknown }
): Promise<SentResult> {
  const client =
    (campaign.whatsapp_phone_number_id
      ? await CloudApi.forPhoneNumber(campaign.whatsapp_phone_number_id, campaign.workspace_id)
      : null) ?? (await CloudApi.forWorkspace(campaign.workspace_id))
  if (!client) throw new Error(`No WhatsApp client for workspace ${campaign.workspace_id}`)

  const tpl = (campaign.template_ref ?? {}) as P
  const name = String(tpl.name ?? "")
  const language = String(tpl.language ?? "en")
  const components = Array.isArray(tpl.components) ? (tpl.components as unknown[]) : []
  if (name === "") throw new Error("Campaign has no WhatsApp template name configured.")

  let phone = contact.phone_e164 ?? ""
  if (!phone.startsWith("+")) phone = `+${phone}`

  // Substitute per-recipient variables in the template components.
  const rendered = renderTemplateComponents(components, contact)

  // Header media: Meta frequently fails to fetch a header image/video/doc by URL
  // ("Media upload error", 131053). Upload it to WhatsApp once and reference it
  // by media id. The link-based `rendered` is kept for the inbox mirror so the
  // header still previews there.
  const forSend = await resolveHeaderMediaIds(client, rendered)

  const resp = await client.sendTemplate(phone, name, language, sendShape(forSend) as never[])

  // Full template `definition` (canonical components + merged parameters) so the
  // inbox can render the body — params-only components render as an empty bubble.
  const definition = await loadTemplateDefinition(campaign.workspace_id, name, language, rendered)

  const template: P = { name, language, components: rendered }
  if (definition) template.definition = definition

  return {
    id: resp.messageId,
    body: summariseTemplate(name, rendered, definition),
    type: "template",
    payload: { template },
  }
}

/** Meta rejects components without parameters — drop them before sending. */
function sendShape(components: unknown[]): P[] {
  return components.filter(
    (c): c is P =>
      !!c &&
      typeof c === "object" &&
      Array.isArray((c as P).parameters) &&
      ((c as P).parameters as unknown[]).length > 0
  )
}

async function loadTemplateDefinition(
  workspaceId: number,
  name: string,
  language: string,
  rendered: unknown[]
): Promise<P[] | null> {
  const template = await prisma.whatsappTemplate.findFirst({
    where: { workspace_id: workspaceId, name, language },
    select: { components: true },
  })
  return buildTemplateDefinition(template?.components ?? null, rendered)
}

/**
 * Replace header media `link`s with WhatsApp media ids by uploading the file to
 * the Cloud API — port of SendCampaignMessageJob::resolveHeaderMediaIds.
 */
async function resolveHeaderMediaIds(client: CloudApi, components: unknown[]): Promise<unknown[]> {
  const out: unknown[] = []
  for (const component of components) {
    if (
      !component ||
      typeof component !== "object" ||
      String((component as P).type ?? "").toLowerCase() !== "header" ||
      !Array.isArray((component as P).parameters)
    ) {
      out.push(component)
      continue
    }
    const params: unknown[] = []
    for (const rawParam of (component as P).parameters as unknown[]) {
      if (!rawParam || typeof rawParam !== "object") {
        params.push(rawParam)
        continue
      }
      const param = { ...(rawParam as P) }
      for (const mediaKey of ["image", "video", "document"]) {
        const media = param[mediaKey] as P | undefined
        if (media && typeof media === "object" && typeof media.link === "string" && media.link !== "") {
          const mediaId = await uploadHeaderMedia(client, media.link)
          const next: P = { id: mediaId }
          if (typeof media.filename === "string" && media.filename !== "") next.filename = media.filename
          param[mediaKey] = next
        }
      }
      params.push(param)
    }
    out.push({ ...(component as P), parameters: params })
  }
  return out
}

const HEADER_MEDIA_TTL_SECONDS = 6 * 60 * 60
const headerMediaMemo = new Map<string, { id: string; expires: number }>()

/**
 * Download a media URL and upload it to WhatsApp, returning the media id.
 * Cached 6h per phone number + URL (Redis, with an in-process fallback) so a
 * campaign uploads each asset once.
 */
async function uploadHeaderMedia(client: CloudApi, url: string): Promise<string> {
  const cacheKey = `wa_header_media:${client.phoneNumberId()}:${createHash("sha1").update(url).digest("hex")}`

  const memo = headerMediaMemo.get(cacheKey)
  if (memo && memo.expires > Date.now()) return memo.id
  const cached = await tryRedis((r) => r.get(cacheKey), null)
  if (cached) return cached

  const resp = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!resp.ok) {
    throw new Error(`Could not download header media (HTTP ${resp.status}) from ${url}`)
  }
  const mime = (resp.headers.get("content-type") || guessMimeFromUrl(url)).split(";")[0].trim()
  const data = Buffer.from(await resp.arrayBuffer())
  const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() || "upload")

  const mediaId = await client.uploadMedia(data, mime, filename)
  if (mediaId === "") throw new Error("WhatsApp returned no media id for header upload.")

  headerMediaMemo.set(cacheKey, { id: mediaId, expires: Date.now() + HEADER_MEDIA_TTL_SECONDS * 1000 })
  await tryRedis((r) => r.set(cacheKey, mediaId, "EX", HEADER_MEDIA_TTL_SECONDS), null)
  return mediaId
}

function guessMimeFromUrl(url: string): string {
  let ext = ""
  try {
    ext = (new URL(url).pathname.split(".").pop() ?? "").toLowerCase()
  } catch {
    ext = ""
  }
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg"
    case "png":
      return "image/png"
    case "webp":
      return "image/webp"
    case "mp4":
      return "video/mp4"
    case "pdf":
      return "application/pdf"
    default:
      return "application/octet-stream"
  }
}

// ── SMS ───────────────────────────────────────────────────────────────────
async function sendSms(
  campaign: { workspace_id: number; payload_json: unknown },
  contact: { phone_e164: string | null; first_name: string | null; last_name: string | null; email: string | null; country: string | null; language: string | null; custom_fields: unknown }
): Promise<SentResult> {
  const payload = (campaign.payload_json ?? {}) as P
  const body = renderText(String(payload.body ?? ""), contact)
  if (body.trim() === "") throw new Error("SMS body is empty after personalization.")

  const driver = await resolveWorkspaceSmsDriver(campaign.workspace_id)
  const result = await driver.send(contact.phone_e164 ?? "", body)
  if (result.status !== "sent") throw new Error("SMS send failed.")

  return { id: result.id, body, type: "text", payload: { body } }
}

// ── Email ─────────────────────────────────────────────────────────────────
async function sendEmail(
  campaign: { workspace_id: number; name: string; payload_json: unknown },
  contact: { email: string | null; first_name: string | null; last_name: string | null; phone_e164: string | null; country: string | null; language: string | null; custom_fields: unknown },
  trackingToken: string | null,
  unsubscribeToken: string | null
): Promise<SentResult> {
  if (!contact.email) throw new Error("Contact has no email address.")

  const payload = (campaign.payload_json ?? {}) as P
  const trackOpens = payload.track_opens !== false
  const trackClicks = payload.track_clicks === true

  const unsubUrl = unsubscribeToken ? unsubscribeUrl(unsubscribeToken) : null
  const context: Record<string, string> = unsubUrl ? { unsubscribe_url: unsubUrl } : {}

  const subject = renderText(String(payload.subject ?? "No subject"), contact)
  let body = renderText(String(payload.body ?? ""), contact, context)

  if (trackingToken && trackClicks) body = wrapLinksForClickTracking(body, trackingToken)
  if (trackingToken && trackOpens) body = injectOpenPixel(body, trackingToken)
  if (unsubUrl && unsubscribeToken) body = injectUnsubscribeFooter(body, unsubscribeToken, unsubUrl)

  const replyTo = payload.reply_to ? String(payload.reply_to) : null
  const extraHeaders = unsubUrl ? listUnsubscribeHeaders(unsubUrl, replyTo) : undefined

  const smtp = await prisma.workspaceSmtpConfig.findFirst({
    where: { workspace_id: campaign.workspace_id, is_active: true },
  })

  const fromEmail = payload.from_email ? String(payload.from_email) : smtp?.from_email
  const fromName = payload.from_name ? String(payload.from_name) : smtp?.from_name

  const from = fromEmail
    ? `"${fromName || env.mail.fromName}" <${fromEmail}>`
    : undefined

  const mail: MailMessage & { headers?: Record<string, string>; replyTo?: string } = {
    to: contact.email,
    subject,
    html: body,
    from,
  }
  if (extraHeaders) mail.headers = extraHeaders
  if (replyTo) mail.replyTo = replyTo

  const override: SmtpOverride | undefined = smtp
    ? {
        host: smtp.host,
        port: smtp.port,
        username: smtp.username,
        password: decryptSmtpPassword(smtp.password),
        encryption: smtp.encryption,
        from_email: fromEmail ?? smtp.from_email,
        from_name: fromName ?? smtp.from_name,
      }
    : undefined

  await sendMail(mail, override)

  return {
    id: `email:${randomUUID()}`,
    body: subject,
    type: "text",
    payload: { subject, body },
  }
}

function decryptSmtpPassword(stored: string): string {
  // Workspace SMTP passwords are stored via crypto.encrypt(). Older/plaintext
  // rows fall back to the raw value.
  if (!stored) return ""
  try {
    return decrypt(stored)
  } catch {
    return stored
  }
}

// ── Inbox mirror ────────────────────────────────────────────────────────────
async function syncToInbox(
  campaign: { id?: number; workspace_id: number; channel: string },
  contact: { id: number; phone_e164: string | null; email: string | null },
  sent: SentResult
): Promise<void> {
  try {
    const channelAccount = await resolveInboxChannelAccount(campaign)

    const externalThreadId =
      campaign.channel === "whatsapp"
        ? (contact.phone_e164 ?? "").replace(/^\+/, "")
        : campaign.channel === "sms"
          ? contact.phone_e164 ?? ""
          : contact.email ?? ""

    let conversation = await prisma.conversation.findFirst({
      where: {
        workspace_id: campaign.workspace_id,
        contact_id: contact.id,
        channel_account_id: channelAccount?.id ?? null,
      },
    })
    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          uuid: randomUUID(),
          workspace_id: campaign.workspace_id,
          contact_id: contact.id,
          channel_account_id: channelAccount?.id ?? null,
          status: "open",
          external_thread_id: externalThreadId || null,
        },
      })
      // Laravel logs every Conversation::created through the model hook; a
      // campaign send is a system actor.
      await logConversationCreated(conversation, null, {
        source: "campaign",
        ...(campaign.id ? { campaign_id: campaign.id } : {}),
      })
    }

    const now = new Date()
    const message = await prisma.message.create({
      data: {
        conversation_id: conversation.id,
        direction: "out",
        channel: campaign.channel,
        type: sent.type === "template" ? "template" : "text",
        payload: sent.payload as unknown as Prisma.InputJsonValue,
        body: sent.body,
        status: "sent",
        provider_message_id: sent.id || null,
        sent_by: "broadcast",
        sent_at: now,
      },
    })

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { last_message_at: now },
    })

    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, {
      id: message.id,
      conversation_id: conversation.id,
      direction: "out",
      type: message.type,
      body: message.body,
      status: message.status,
      sent_at: now,
    })
  } catch (e) {
    // Never let inbox mirroring fail the campaign send.
    console.warn("[campaign.inbox.sync_failed]", {
      workspace_id: campaign.workspace_id,
      contact_id: contact.id,
      channel: campaign.channel,
      error: (e as Error).message,
    })
  }
}

async function resolveInboxChannelAccount(campaign: { workspace_id: number; channel: string }) {
  if (campaign.channel === "whatsapp") {
    const client = await CloudApi.forWorkspace(campaign.workspace_id)
    const phoneNumberId = client?.phoneNumberId()
    if (phoneNumberId) {
      const match = await prisma.channelAccount.findFirst({
        where: { workspace_id: campaign.workspace_id, channel: "whatsapp", phone_number_id: phoneNumberId },
        orderBy: [{ status: "asc" }, { id: "asc" }],
      })
      if (match) return match
    }
  }
  return prisma.channelAccount.findFirst({
    where: { workspace_id: campaign.workspace_id, channel: campaign.channel as never },
    orderBy: [{ status: "asc" }, { id: "asc" }],
  })
}
