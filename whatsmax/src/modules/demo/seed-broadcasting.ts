import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { resolveEligibleContactIds } from "@/modules/broadcasting/services/audience"
import { computeTotals } from "@/modules/broadcasting/services/totals"
import { encrypt, encryptJson } from "../../lib/crypto"
import { activityAt, dayAt, dayStart, fakeId, fakeToken, type Rand } from "./support"
import type { DemoChannels } from "./seed-channels"

/**
 * Broadcast campaigns across every channel and every status the list page can
 * render, plus the SMS gateway and workspace SMTP rows that let them send.
 *
 * Two things are computed rather than asserted:
 *   - the recipient list comes from the app's own `resolveEligibleContactIds`,
 *     so a campaign's audience is exactly what re-launching it would pick, with
 *     the same opt-in and deliverability filter;
 *   - `totals_json` is written from `computeTotals()` after the recipients
 *     exist, so the delivery rate on the card is the recipients' real spread.
 */

interface CampaignSpec {
  name: string
  channel: "whatsapp" | "sms" | "email" | "whatsapp_qr"
  status: "draft" | "queued" | "sending" | "paused" | "completed" | "failed"
  audience: { type: "segment" | "tag" | "contact_list"; key: string }
  sentDaysAgo: number | null
  scheduleDaysAhead?: number
  template?: string
  subject?: string
  body: string
  /** Share of recipients that reached each terminal state. */
  mix: { delivered: number; read: number; failed: number; sent: number; queued: number }
  clickRate: number
  optOutRate: number
}

const SPECS: CampaignSpec[] = [
  {
    name: "Autumn Reset — 20% off 60-minute treatments",
    channel: "whatsapp",
    status: "completed",
    audience: { type: "segment", key: "WhatsApp opt-in (US)" },
    sentDaysAgo: 34,
    template: "seasonal_offer",
    body: "{{1}}, our {{2}} is here — {{3}}% off every 60-minute treatment booked before {{4}}. Time to exhale.",
    mix: { delivered: 26, read: 64, failed: 6, sent: 4, queued: 0 },
    clickRate: 0.21,
    optOutRate: 0.014,
  },
  {
    name: "Membership renewal — October",
    channel: "whatsapp",
    status: "completed",
    audience: { type: "tag", key: "Gold member" },
    sentDaysAgo: 17,
    template: "membership_renewal",
    body: "Hi {{1}}, your {{2}} membership renews on {{3}} at {{4}}. Nothing to do — your included treatments roll over.",
    mix: { delivered: 21, read: 73, failed: 3, sent: 3, queued: 0 },
    clickRate: 0.34,
    optOutRate: 0.004,
  },
  {
    name: "Gift card launch",
    channel: "email",
    status: "completed",
    audience: { type: "segment", key: "Newsletter subscribers" },
    sentDaysAgo: 48,
    subject: "Give an hour of calm — SpaGreen gift cards are here",
    body: "Hi {{contact.first_name}},\n\nOur digital gift cards are live: any amount from $50, delivered by email in seconds, and they never expire.\n\nBrowse gift cards → spagreen.net/gift-cards\n\n— The SpaGreen team",
    mix: { delivered: 44, read: 48, failed: 5, sent: 3, queued: 0 },
    clickRate: 0.17,
    optOutRate: 0.021,
  },
  {
    name: "Weekend flash — 2 hours only",
    channel: "sms",
    status: "completed",
    audience: { type: "contact_list", key: "" },
    sentDaysAgo: 9,
    body: "SpaGreen: 25% off any treatment booked in the next 2 hours. spagreen.net/book — reply STOP to opt out.",
    mix: { delivered: 62, read: 22, failed: 11, sent: 5, queued: 0 },
    clickRate: 0.12,
    optOutRate: 0.038,
  },
  {
    name: "New treatment menu is live",
    channel: "whatsapp",
    status: "sending",
    audience: { type: "segment", key: "European guests" },
    sentDaysAgo: 0,
    template: "seasonal_offer",
    body: "{{1}}, the new season menu is live — three new rituals and a longer Hot Stone. Take a look.",
    mix: { delivered: 34, read: 22, failed: 2, sent: 18, queued: 24 },
    clickRate: 0.09,
    optOutRate: 0.003,
  },
  {
    name: "Bridal open evening — 14 November",
    channel: "whatsapp",
    status: "queued",
    audience: { type: "tag", key: "Bridal" },
    sentDaysAgo: null,
    scheduleDaysAhead: 6,
    template: "seasonal_offer",
    body: "{{1}}, you're invited to our bridal open evening on 14 November — bubbles, mini-facials and 20% off packages booked on the night.",
    mix: { delivered: 0, read: 0, failed: 0, sent: 0, queued: 100 },
    clickRate: 0,
    optOutRate: 0,
  },
  {
    name: "Win back lapsed members",
    channel: "whatsapp_qr",
    status: "paused",
    audience: { type: "tag", key: "Lapsed" },
    sentDaysAgo: 3,
    body: "We've missed you, {{contact.first_name}} 🌿 25% off any treatment booked this month — just reply BOOK.",
    mix: { delivered: 18, read: 12, failed: 4, sent: 9, queued: 57 },
    clickRate: 0.06,
    optOutRate: 0.009,
  },
  {
    name: "Winter wellness (draft)",
    channel: "whatsapp",
    status: "draft",
    audience: { type: "segment", key: "VIP customers" },
    sentDaysAgo: null,
    body: "Hi {{contact.first_name}}, our winter rituals open for booking on 1 December. VIPs get first pick of the slots.",
    mix: { delivered: 0, read: 0, failed: 0, sent: 0, queued: 0 },
    clickRate: 0,
    optOutRate: 0,
  },
  {
    name: "Loyalty points balance update",
    channel: "whatsapp",
    status: "failed",
    audience: { type: "tag", key: "Silver member" },
    sentDaysAgo: 26,
    template: "membership_renewal",
    body: "Hi {{1}}, you have {{2}} loyalty points — enough for {{3}}.",
    mix: { delivered: 4, read: 2, failed: 88, sent: 6, queued: 0 },
    clickRate: 0.01,
    optOutRate: 0,
  },
]

const FAILURE_REASONS = [
  "(#131026) Message undeliverable — the recipient's number is not a WhatsApp account.",
  "(#131047) Re-engagement message — more than 24 hours since the customer last replied.",
  "(#132000) Template parameter count does not match the approved template.",
  "Carrier rejected the message: landline number.",
  "Mailbox unavailable (SMTP 550 5.1.1).",
]

export async function seedBroadcasting(
  prisma: PrismaClient,
  workspaceId: number,
  ownerId: number,
  channels: DemoChannels,
  segmentIds: Record<string, number>,
  tagIds: Record<string, number>,
  rand: Rand
): Promise<void> {
  await seedSendingInfrastructure(prisma, workspaceId, rand)
  if ((await prisma.campaign.count({ where: { workspace_id: workspaceId } })) > 0) return

  for (const spec of SPECS) {
    const audienceRef =
      spec.audience.type === "segment"
        ? String(segmentIds[spec.audience.key] ?? "")
        : spec.audience.type === "tag"
          ? String(tagIds[spec.audience.key] ?? "")
          : null

    const createdAt =
      spec.sentDaysAgo !== null ? activityAt(rand, spec.sentDaysAgo + 1) : dayStart(rand.int(1, 5))

    const template = spec.template
      ? channels.templates.find((t) => t.name === spec.template)
      : undefined

    const campaign = await prisma.campaign.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        name: spec.name,
        channel: spec.channel,
        whatsapp_phone_number_id: spec.channel === "whatsapp" ? channels.phoneNumberId : null,
        channel_account_id: spec.channel === "whatsapp_qr" ? channels.qrAccountId : null,
        audience_type: spec.audience.type,
        audience_ref: audienceRef,
        template_ref: template
          ? ({ name: template.name, language: template.language } as Prisma.InputJsonValue)
          : undefined,
        payload_json: {
          body: spec.body,
          ...(spec.subject ? { subject: spec.subject } : {}),
        } as Prisma.InputJsonValue,
        schedule_at:
          spec.scheduleDaysAhead !== undefined ? dayAt(-spec.scheduleDaysAhead, 10, 0) : null,
        timezone: "America/Los_Angeles",
        status: spec.status,
        created_by: ownerId,
        created_at: createdAt,
      },
    })

    if (spec.status === "draft") continue

    // The audience the app itself would resolve — same opt-in and
    // deliverability rules as a real launch.
    const contactIds = await resolveEligibleContactIds({
      id: campaign.id,
      workspace_id: workspaceId,
      // whatsapp_qr shares WhatsApp's opt-in column.
      channel: spec.channel === "whatsapp_qr" ? "whatsapp" : spec.channel,
      audience_type: spec.audience.type,
      audience_ref: audienceRef,
    })
    if (contactIds.length === 0) continue

    const sentAtBase =
      spec.sentDaysAgo !== null ? activityAt(rand, spec.sentDaysAgo) : new Date()

    const buckets = ["delivered", "read", "failed", "sent", "queued"] as const
    const weights = buckets.map((b) => [b, spec.mix[b]] as const).filter(([, w]) => w > 0)

    const rows: Prisma.CampaignRecipientCreateManyInput[] = []
    for (const [index, contactId] of contactIds.entries()) {
      const status = spec.status === "queued" ? "queued" : rand.weighted(weights)
      // One send every ~90ms is the launcher's real throttle.
      const sentAt = new Date(sentAtBase.getTime() + index * 90)
      const deliveredAt =
        status === "delivered" || status === "read"
          ? new Date(sentAt.getTime() + rand.int(2, 90) * 1000)
          : null
      const readAt =
        status === "read" && deliveredAt
          ? new Date(deliveredAt.getTime() + rand.int(30, 7200) * 1000)
          : null
      const clickedAt =
        readAt && rand.next() < spec.clickRate
          ? new Date(readAt.getTime() + rand.int(5, 900) * 1000)
          : null
      const optedOutAt =
        (readAt || deliveredAt) && rand.next() < spec.optOutRate
          ? new Date((readAt ?? deliveredAt!).getTime() + rand.int(60, 3600) * 1000)
          : null

      rows.push({
        campaign_id: campaign.id,
        contact_id: contactId,
        status,
        provider_message_id:
          status === "queued" || status === "failed" ? null : `wamid.${fakeId(rand, 26).toUpperCase()}`,
        tracking_token: fakeToken(rand, 32),
        unsubscribe_token: fakeToken(rand, 32),
        sent_at: status === "queued" ? null : sentAt,
        delivered_at: deliveredAt,
        read_at: readAt,
        clicked_at: clickedAt,
        opted_out_at: optedOutAt,
        failed_reason: status === "failed" ? rand.pick(FAILURE_REASONS) : null,
        created_at: sentAt,
      })
    }
    await prisma.campaignRecipient.createMany({ data: rows })

    // Totals come out of the rows, never the other way round.
    const totals = await computeTotals(campaign.id)
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        totals_json: {
          ...totals,
          ...(spec.status === "failed"
            ? { failed_reason: "Template parameter mismatch — Meta rejected 88% of sends." }
            : {}),
        } as unknown as Prisma.InputJsonValue,
      },
    })
  }
}

/** SMS gateways and the workspace's own SMTP sender. */
async function seedSendingInfrastructure(
  prisma: PrismaClient,
  workspaceId: number,
  rand: Rand
): Promise<void> {
  await prisma.smsProviderConfig.upsert({
    where: { workspace_id_provider: { workspace_id: workspaceId, provider: "twilio" } },
    create: {
      workspace_id: workspaceId,
      provider: "twilio",
      credentials: encryptJson({
        account_sid: `AC${fakeId(rand, 32)}`,
        auth_token: fakeId(rand, 32),
        from: "+14155550188",
      }),
      sender_id: "+14155550188",
      is_default: true,
      created_at: dayStart(97),
    },
    update: {},
  })
  await prisma.smsProviderConfig.upsert({
    where: { workspace_id_provider: { workspace_id: workspaceId, provider: "messagebird" } },
    create: {
      workspace_id: workspaceId,
      provider: "messagebird",
      credentials: encryptJson({ access_key: fakeId(rand, 25) }),
      sender_id: "SpaGreen",
      is_default: false,
      created_at: dayStart(60),
    },
    update: {},
  })

  const smtp = await prisma.workspaceSmtpConfig.findFirst({ where: { workspace_id: workspaceId } })
  if (!smtp) {
    await prisma.workspaceSmtpConfig.create({
      data: {
        workspace_id: workspaceId,
        host: "smtp.mailgun.org",
        port: 587,
        username: "postmaster@mg.spagreen.net",
        password: encrypt(fakeToken(rand, 24)),
        encryption: "tls",
        from_email: "care@spagreen.net",
        from_name: "SpaGreen Wellness",
        is_active: true,
        created_at: dayStart(97),
      },
    })
  }
}
