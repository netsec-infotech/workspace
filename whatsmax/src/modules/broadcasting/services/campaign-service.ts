import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { env } from "@/lib/env"
import { QUEUES, dispatch } from "@/lib/queue"
import { sendMail, type MailMessage, type SmtpOverride } from "@/lib/mailer"
import { decrypt } from "@/lib/crypto"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { renderText, renderTemplateComponents } from "./personalizer"
import { resolveWorkspaceSmsDriver } from "./sms-manager"
import { computeTotals, updateCampaignTotals } from "./totals"

type Channel = "whatsapp" | "sms" | "email"
type P = Record<string, unknown>

export interface CampaignInput {
  name: string
  channel: Channel
  audience_type: string
  audience_ref?: string | null
  whatsapp_phone_number_id?: string | null
  template_ref?: unknown
  payload_json?: unknown
  body_text?: string
  subject?: string
  timezone?: string | null
  schedule_at?: string | null
}

function payloadFrom(data: CampaignInput): P {
  if (data.payload_json && typeof data.payload_json === "object") {
    return data.payload_json as P
  }
  return { body: data.body_text ?? "", subject: data.subject ?? "" }
}

/**
 * Mirrors CampaignController::store — a new campaign is ALWAYS a draft, even
 * with a schedule_at. It only becomes `queued` through launchCampaign(), which
 * is where the WhatsApp readiness check, the plan limit and usage tracking run.
 */
export async function createCampaign(workspaceId: number, userId: number, data: CampaignInput) {
  return prisma.campaign.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: data.name,
      channel: data.channel,
      audience_type: data.audience_type as never,
      audience_ref: data.audience_ref ?? null,
      whatsapp_phone_number_id: data.whatsapp_phone_number_id ?? null,
      template_ref: (data.template_ref ?? undefined) as never,
      payload_json: payloadFrom(data) as never,
      timezone: data.timezone ?? null,
      schedule_at: data.schedule_at ? new Date(data.schedule_at) : null,
      status: "draft",
      created_by: userId,
    },
  })
}

export const CAMPAIGNS_PER_PAGE = 25

/** CampaignController::index — channel/status filters, latest first, 25 per page. */
export async function listCampaigns(
  workspaceId: number,
  filters: { channel?: string; status?: string; page?: number } = {}
) {
  const page = Math.max(1, filters.page ?? 1)
  const where = {
    workspace_id: workspaceId,
    ...(filters.channel ? { channel: filters.channel as never } : {}),
    ...(filters.status ? { status: filters.status as never } : {}),
  }
  const [total, rows] = await Promise.all([
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (page - 1) * CAMPAIGNS_PER_PAGE,
      take: CAMPAIGNS_PER_PAGE,
    }),
  ])
  return {
    data: rows.map((c) => ({
      id: c.id,
      uuid: c.uuid,
      name: c.name,
      channel: c.channel,
      status: c.status,
      audience_type: c.audience_type,
      totals_json: normaliseTotals(c.totals_json),
      schedule_at: c.schedule_at ? c.schedule_at.toISOString() : null,
      timezone: c.timezone,
      created_at: c.created_at.toISOString(),
    })),
    meta: {
      total,
      page,
      per_page: CAMPAIGNS_PER_PAGE,
      last_page: Math.max(1, Math.ceil(total / CAMPAIGNS_PER_PAGE)),
    },
  }
}

function normaliseTotals(raw: unknown): Record<string, number | string> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, number | string>)
    : {}
}

export async function getCampaignWithStats(workspaceId: number, uuid: string) {
  let campaign = await prisma.campaign.findFirst({ where: { uuid, workspace_id: workspaceId } })
  if (!campaign) return null
  // Only recalculate (and persist) totals for campaigns that are still changing —
  // completed/failed/draft ones have stable totals_json (CampaignController::show).
  if (["queued", "sending", "paused"].includes(campaign.status)) {
    await updateCampaignTotals(campaign.id)
    campaign = (await prisma.campaign.findUnique({ where: { id: campaign.id } })) ?? campaign
  }
  const stats = await computeTotals(campaign.id)
  return { campaign, stats }
}

/** The 10 most recently updated recipients — Show page "Recent activity". */
export async function recentRecipients(campaignId: number, take = 10) {
  const recipients = await prisma.campaignRecipient.findMany({
    where: { campaign_id: campaignId },
    orderBy: [{ updated_at: "desc" }, { id: "desc" }],
    take,
  })
  const contacts = await prisma.contact.findMany({
    where: { id: { in: recipients.map((r) => r.contact_id) } },
    select: { id: true, first_name: true, last_name: true, phone_e164: true, email: true },
  })
  const byId = new Map(contacts.map((c) => [c.id, c]))
  return recipients.map((r) => ({
    id: r.id,
    contact_id: r.contact_id,
    status: r.status,
    failed_reason: r.failed_reason,
    sent_at: r.sent_at?.toISOString() ?? null,
    delivered_at: r.delivered_at?.toISOString() ?? null,
    read_at: r.read_at?.toISOString() ?? null,
    updated_at: r.updated_at.toISOString(),
    contact: byId.get(r.contact_id) ?? {
      id: r.contact_id,
      first_name: null,
      last_name: null,
      phone_e164: null,
      email: null,
    },
  }))
}

/** CampaignController::destroy — only drafts can be deleted. */
export async function deleteCampaign(workspaceId: number, uuid: string): Promise<void> {
  const campaign = await requireCampaign(workspaceId, uuid)
  if (campaign.status !== "draft") {
    throw new HttpError(422, "Only draft campaigns can be deleted.")
  }
  await prisma.campaignRecipient.deleteMany({ where: { campaign_id: campaign.id } })
  await prisma.campaign.delete({ where: { id: campaign.id } })
}

/**
 * Draft autosave — upsert a minimal draft as the wizard advances. Mirrors
 * CampaignController::storeDraft. Only updates existing rows still in `draft`.
 */
export async function upsertDraft(
  workspaceId: number,
  userId: number,
  data: CampaignInput & { uuid?: string | null }
) {
  const fields = {
    name: data.name,
    channel: data.channel,
    whatsapp_phone_number_id: data.whatsapp_phone_number_id ?? null,
    audience_type: (data.audience_type ?? "segment") as never,
    audience_ref: data.audience_ref ?? null,
    template_ref: (data.template_ref ?? undefined) as never,
    payload_json: (data.payload_json ?? undefined) as never,
    timezone: data.timezone ?? null,
    schedule_at: data.schedule_at ? new Date(data.schedule_at) : null,
  }

  if (data.uuid) {
    const existing = await prisma.campaign.findFirst({
      where: { uuid: data.uuid, workspace_id: workspaceId, status: "draft" },
    })
    if (existing) {
      await prisma.campaign.update({ where: { id: existing.id }, data: fields })
      return { uuid: existing.uuid }
    }
  }

  const created = await prisma.campaign.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      status: "draft",
      created_by: userId,
      ...fields,
    },
  })
  return { uuid: created.uuid }
}

/** Full update — only drafts / paused campaigns are editable. */
export async function updateCampaign(workspaceId: number, uuid: string, data: CampaignInput) {
  const campaign = await requireCampaign(workspaceId, uuid)
  if (!["draft", "paused"].includes(campaign.status)) {
    throw new HttpError(422, "Only drafts or paused campaigns can be edited.")
  }
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      name: data.name,
      channel: data.channel,
      whatsapp_phone_number_id: data.whatsapp_phone_number_id ?? null,
      audience_type: data.audience_type as never,
      audience_ref: data.audience_ref ?? null,
      template_ref: (data.template_ref ?? undefined) as never,
      payload_json: payloadFrom(data) as never,
      timezone: data.timezone ?? null,
      schedule_at: data.schedule_at ? new Date(data.schedule_at) : null,
    },
  })
  return { uuid }
}

/**
 * Launch a campaign — enqueues the async delivery engine. Mirrors
 * CampaignController::launch. Immediate campaigns dispatch the launch job now;
 * future-scheduled ones are picked up by the launch-scheduled-campaigns task.
 */
export async function launchCampaign(
  workspaceId: number,
  uuid: string,
  opts: { schedule_at?: string | null; hasScheduleAt?: boolean } = {}
) {
  const campaign = await requireCampaign(workspaceId, uuid)
  // draft/paused = user launch; queued = already transitioned by a caller (e.g.
  // the /api/v1 route) that just wants the delivery job enqueued. Idempotent:
  // re-dispatching after the job set status=sending is a no-op in handleLaunch.
  if (!["draft", "paused", "queued"].includes(campaign.status)) {
    throw new HttpError(422, "Cannot launch this campaign.")
  }

  let scheduleAt: Date | null = campaign.schedule_at
  if (opts.hasScheduleAt) {
    scheduleAt = opts.schedule_at ? new Date(opts.schedule_at) : null
  }

  if (campaign.channel === "whatsapp") {
    await assertWhatsAppReady(campaign)
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: "queued", schedule_at: scheduleAt },
  })

  const immediate = !scheduleAt || scheduleAt.getTime() <= Date.now()
  if (immediate) {
    await dispatch(QUEUES.broadcast, "launch", { campaignId: campaign.id }, { attempts: 2 })
  }

  return {
    uuid,
    status: "queued" as const,
    scheduled: !immediate,
    schedule_at: scheduleAt ? scheduleAt.toISOString() : null,
  }
}

export async function pauseCampaign(workspaceId: number, uuid: string) {
  const campaign = await requireCampaign(workspaceId, uuid)
  if (!["queued", "sending"].includes(campaign.status)) {
    throw new HttpError(422, "Only queued or sending campaigns can be paused.")
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "paused" } })
  return { uuid, status: "paused" }
}

/** Resume a paused campaign — re-enqueue the launch job (recipient insert is idempotent). */
export async function resumeCampaign(workspaceId: number, uuid: string) {
  const campaign = await requireCampaign(workspaceId, uuid)
  if (campaign.status !== "paused") {
    throw new HttpError(422, "Only paused campaigns can be resumed.")
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "queued" } })

  const immediate = !campaign.schedule_at || campaign.schedule_at.getTime() <= Date.now()
  if (immediate) {
    await dispatch(QUEUES.broadcast, "launch", { campaignId: campaign.id }, { attempts: 2 })
  }
  return { uuid, status: "queued" }
}

/**
 * Test-send this campaign's content to a single phone/email using a synthetic
 * contact built from the requesting user. Mirrors CampaignController::testSend.
 */
export async function testSendCampaign(
  workspaceId: number,
  uuid: string,
  target: { phone_e164?: string | null; email?: string | null },
  user: { name?: string | null }
): Promise<{ ok: true; message_id: string; channel: Channel }> {
  const campaign = await requireCampaign(workspaceId, uuid)
  const channel = campaign.channel as Channel

  const phone = target.phone_e164 ? target.phone_e164.replace(/[\s\-()]/g, "") : null
  const email = target.email ?? null
  if (!phone && !email) {
    throw new HttpError(422, "Provide either a phone or email to test.")
  }

  const fullName = user.name ?? ""
  const contact = {
    phone_e164: phone,
    email,
    first_name: fullName ? fullName.split(" ")[0] : "Test",
    last_name: fullName.includes(" ") ? fullName.slice(fullName.indexOf(" ") + 1).trim() : "User",
    country: null,
    language: null,
    custom_fields: null,
  }

  const payload = (campaign.payload_json ?? {}) as P

  if (channel === "whatsapp") {
    if (!contact.phone_e164) throw new HttpError(422, "Phone is required for a WhatsApp test send.")
    const tpl = (campaign.template_ref ?? {}) as P
    const name = String(tpl.name ?? "")
    const language = String(tpl.language ?? "en")
    const components = Array.isArray(tpl.components) ? (tpl.components as unknown[]) : []
    if (name === "") throw new HttpError(422, "Pick a WhatsApp template before sending a test.")

    const client =
      (campaign.whatsapp_phone_number_id
        ? await CloudApi.forPhoneNumber(campaign.whatsapp_phone_number_id, workspaceId)
        : null) ?? (await CloudApi.forWorkspace(workspaceId))
    if (!client) throw new HttpError(422, "No WhatsApp client configured for this workspace.")

    let to = contact.phone_e164
    if (!to.startsWith("+")) to = `+${to}`
    const rendered = renderTemplateComponents(components, contact) as never[]
    const resp = await client.sendTemplate(to, name, language, rendered)
    return { ok: true, message_id: resp.messageId, channel }
  }

  if (channel === "sms") {
    if (!contact.phone_e164) throw new HttpError(422, "Phone is required for an SMS test send.")
    const body = renderText(String(payload.body ?? ""), contact)
    if (body.trim() === "") throw new HttpError(422, "SMS body is empty after personalization.")
    const driver = await resolveWorkspaceSmsDriver(workspaceId)
    const result = await driver.send(contact.phone_e164, body)
    if (result.status !== "sent") throw new HttpError(500, "SMS send failed.")
    return { ok: true, message_id: result.id, channel }
  }

  // email
  if (!contact.email) throw new HttpError(422, "Email is required for an email test send.")
  const subject = renderText(`[TEST] ${String(payload.subject ?? "No subject")}`, contact)
  const body = renderText(String(payload.body ?? ""), contact)
  const smtp = await prisma.workspaceSmtpConfig.findFirst({
    where: { workspace_id: workspaceId, is_active: true },
  })
  const fromEmail = payload.from_email ? String(payload.from_email) : smtp?.from_email
  const fromName = payload.from_name ? String(payload.from_name) : smtp?.from_name
  const mail: MailMessage & { replyTo?: string } = {
    to: contact.email,
    subject,
    html: body,
    from: fromEmail ? `"${fromName || env.mail.fromName}" <${fromEmail}>` : undefined,
  }
  if (payload.reply_to) mail.replyTo = String(payload.reply_to)
  const override: SmtpOverride | undefined = smtp
    ? {
        host: smtp.host,
        port: smtp.port,
        username: smtp.username,
        password: safeDecrypt(smtp.password),
        encryption: smtp.encryption,
        from_email: fromEmail ?? smtp.from_email,
        from_name: fromName ?? smtp.from_name,
      }
    : undefined
  await sendMail(mail, override)
  return { ok: true, message_id: `email-test:${randomUUID()}`, channel }
}

// ── helpers ───────────────────────────────────────────────────────────────

async function requireCampaign(workspaceId: number, uuid: string) {
  const campaign = await prisma.campaign.findFirst({ where: { uuid, workspace_id: workspaceId } })
  if (!campaign) throw new HttpError(404, "Campaign not found.")
  return campaign
}

function safeDecrypt(stored: string): string {
  if (!stored) return ""
  try {
    return decrypt(stored)
  } catch {
    return stored
  }
}

async function assertWhatsAppReady(campaign: {
  workspace_id: number
  whatsapp_phone_number_id: string | null
  template_ref: unknown
}) {
  const client =
    (campaign.whatsapp_phone_number_id
      ? await CloudApi.forPhoneNumber(campaign.whatsapp_phone_number_id, campaign.workspace_id)
      : null) ?? (await CloudApi.forWorkspace(campaign.workspace_id))
  if (!client) {
    throw new HttpError(
      422,
      "WhatsApp is not ready: connect a WABA on Channel Setup and sync at least one phone number."
    )
  }
  const tpl = (campaign.template_ref ?? {}) as P
  const name = String(tpl.name ?? "")
  if (name === "") throw new HttpError(422, "Select an approved WhatsApp template before launching.")

  const approved = await prisma.whatsappTemplate.findFirst({
    where: {
      workspace_id: campaign.workspace_id,
      name,
      language: String(tpl.language ?? "en"),
      status: "APPROVED",
    },
    select: { id: true },
  })
  if (!approved) {
    throw new HttpError(
      422,
      `Template "${name}" is not APPROVED. Sync templates from Meta on the Templates page, then try again.`
    )
  }
}
