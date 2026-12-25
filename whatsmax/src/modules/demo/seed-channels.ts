import type { Prisma, PrismaClient } from "@prisma/client"
import { encrypt, encryptJson, sha256 } from "../../lib/crypto"
import { dayStart, fakeId, fakeToken, type Rand } from "./support"

/**
 * Everything a workspace has to connect before it can message anyone: the
 * WhatsApp Business Account and its two numbers, one ChannelAccount per
 * supported transport, the approved template library, auto-replies, the site
 * widget and a linked QR (Baileys) session.
 *
 * Credentials are encrypted with the app's real APP_ENCRYPTION_KEY so the rows
 * decrypt cleanly in the UI — the values themselves are obvious fakes, so a
 * demo send fails at the provider instead of hitting a stranger's account.
 */

export interface DemoChannels {
  whatsappAccountId: number
  instagramAccountId: number
  messengerAccountId: number
  smsAccountId: number
  emailAccountId: number
  qrAccountId: number
  wabaId: string
  phoneNumberId: string
  displayPhone: string
  /** Approved marketing/utility templates, usable as campaign template_ref. */
  templates: { id: number; name: string; language: string }[]
}

const WABA_ID = "104839271650382"
const PHONE_NUMBER_ID = "108273645019283"
const SECOND_PHONE_NUMBER_ID = "108273645019284"
const DISPLAY_PHONE = "+1 415 555 0142"

type TemplateSeed = {
  name: string
  language: string
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION"
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED"
  components: Prisma.InputJsonValue
  rejection_reason?: string
  createdDaysAgo: number
}

const TEMPLATES: TemplateSeed[] = [
  {
    name: "appointment_reminder",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    createdDaysAgo: 110,
    components: [
      { type: "HEADER", format: "TEXT", text: "Your SpaGreen appointment" },
      {
        type: "BODY",
        text: "Hi {{1}}, this is a reminder for your {{2}} on {{3}} at {{4}}. Reply RESCHEDULE if you need a different time.",
        example: { body_text: [["Olivia", "Deep Tissue Massage", "Thursday 14 May", "3:30 PM"]] },
      },
      { type: "FOOTER", text: "SpaGreen Wellness · 1180 Sutter St" },
      {
        type: "BUTTONS",
        buttons: [
          { type: "QUICK_REPLY", text: "Confirm" },
          { type: "QUICK_REPLY", text: "Reschedule" },
        ],
      },
    ],
  },
  {
    name: "booking_confirmation",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    createdDaysAgo: 108,
    components: [
      {
        type: "BODY",
        text: "You're booked, {{1}}! {{2}} on {{3}} at {{4}} with {{5}}. Please arrive 10 minutes early to enjoy the relaxation lounge.",
        example: {
          body_text: [["Olivia", "Signature Glow Facial", "Friday 15 May", "11:00 AM", "Priya"]],
        },
      },
      { type: "FOOTER", text: "Free changes up to 24h before" },
      {
        type: "BUTTONS",
        buttons: [{ type: "URL", text: "Manage booking", url: "https://spagreen.net/booking" }],
      },
    ],
  },
  {
    name: "seasonal_offer",
    language: "en",
    category: "MARKETING",
    status: "APPROVED",
    createdDaysAgo: 74,
    components: [
      { type: "HEADER", format: "IMAGE", example: { header_handle: ["https://spagreen.net/media/seasonal.jpg"] } },
      {
        type: "BODY",
        text: "{{1}}, our {{2}} is here — {{3}}% off every 60-minute treatment booked before {{4}}. Time to exhale.",
        example: { body_text: [["Olivia", "Autumn Reset", "20", "30 September"]] },
      },
      { type: "FOOTER", text: "Reply STOP to unsubscribe" },
      {
        type: "BUTTONS",
        buttons: [
          { type: "URL", text: "Book now", url: "https://spagreen.net/book" },
          { type: "QUICK_REPLY", text: "Not now" },
        ],
      },
    ],
  },
  {
    name: "membership_renewal",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    createdDaysAgo: 66,
    components: [
      {
        type: "BODY",
        text: "Hi {{1}}, your {{2}} membership renews on {{3}} at {{4}}. Nothing to do — your included treatments roll over.",
        example: { body_text: [["Olivia", "Gold", "1 October", "$79"]] },
      },
      {
        type: "BUTTONS",
        buttons: [{ type: "URL", text: "View membership", url: "https://spagreen.net/membership" }],
      },
    ],
  },
  {
    name: "abandoned_cart_recovery",
    language: "en",
    category: "MARKETING",
    status: "APPROVED",
    createdDaysAgo: 51,
    components: [
      {
        type: "BODY",
        text: "You left {{1}} in your basket, {{2}}. We've held it for 24 hours — checkout is one tap away.",
        example: { body_text: [["the Lavender Calm Body Oil", "Olivia"]] },
      },
      {
        type: "BUTTONS",
        buttons: [{ type: "URL", text: "Complete order", url: "https://shop.spagreen.net/cart" }],
      },
    ],
  },
  {
    name: "post_treatment_followup",
    language: "en",
    category: "UTILITY",
    status: "APPROVED",
    createdDaysAgo: 42,
    components: [
      {
        type: "BODY",
        text: "How are you feeling after your {{1}}, {{2}}? Reply with a number from 1-5 — it goes straight to your therapist.",
        example: { body_text: [["Hot Stone Massage", "Olivia"]] },
      },
    ],
  },
  {
    name: "waitlist_opening",
    language: "es",
    category: "UTILITY",
    status: "PENDING",
    createdDaysAgo: 5,
    components: [
      {
        type: "BODY",
        text: "¡Hola {{1}}! Se ha liberado un hueco para {{2}} el {{3}}. ¿Lo quieres?",
        example: { body_text: [["Sofía", "Masaje Sueco", "jueves a las 16:00"]] },
      },
      {
        type: "BUTTONS",
        buttons: [
          { type: "QUICK_REPLY", text: "Sí, resérvalo" },
          { type: "QUICK_REPLY", text: "Ahora no" },
        ],
      },
    ],
  },
  {
    name: "flash_sale_48h",
    language: "en",
    category: "MARKETING",
    status: "REJECTED",
    rejection_reason:
      "The template contains promotional content in the header that Meta classifies as misleading urgency. Remove \"LAST CHANCE\" and resubmit.",
    createdDaysAgo: 19,
    components: [
      { type: "HEADER", format: "TEXT", text: "LAST CHANCE — 48 HOURS ONLY" },
      {
        type: "BODY",
        text: "{{1}}, grab 40% off every treatment. Ends midnight tomorrow.",
        example: { body_text: [["Olivia"]] },
      },
    ],
  },
  {
    name: "login_verification_code",
    language: "en",
    category: "AUTHENTICATION",
    status: "APPROVED",
    createdDaysAgo: 88,
    components: [
      {
        type: "BODY",
        text: "{{1}} is your SpaGreen verification code. It expires in 10 minutes.",
        example: { body_text: [["482913"]] },
      },
      { type: "FOOTER", text: "Never share this code with anyone." },
    ],
  },
  {
    name: "class_schedule_update",
    language: "en",
    category: "UTILITY",
    status: "PAUSED",
    createdDaysAgo: 31,
    components: [
      {
        type: "BODY",
        text: "Heads up {{1}} — {{2}} has moved to {{3}} from next week.",
        example: { body_text: [["Olivia", "Sunrise Yoga", "7:15 AM"]] },
      },
    ],
  },
]

export async function seedChannels(
  prisma: PrismaClient,
  workspaceId: number,
  ownerId: number,
  rand: Rand
): Promise<DemoChannels> {
  // ── WhatsApp Business Account + numbers ───────────────────────────────────
  const verifyToken = fakeToken(rand, 36)
  let waba = await prisma.whatsappBusinessAccount.findUnique({ where: { waba_id: WABA_ID } })
  if (!waba) {
    waba = await prisma.whatsappBusinessAccount.create({
      data: {
        workspace_id: workspaceId,
        waba_id: WABA_ID,
        credentials: encryptJson({
          system_user_token: `EAADEMO${fakeToken(rand, 48)}`,
          access_token: `EAADEMO${fakeToken(rand, 48)}`,
          token_source: "embedded_signup",
        }),
        webhook_verify_token: encrypt(verifyToken),
        webhook_verify_token_hash: sha256(verifyToken),
        status: "active",
        meta_json: {
          display_name: "SpaGreen Wellness",
          currency: "USD",
          timezone_id: "7",
          connected_via: "embedded_signup",
          message_template_namespace: fakeId(rand, 32),
        },
        created_at: dayStart(126),
      },
    })
  }

  for (const [phoneId, phone, name, tier, quality] of [
    [PHONE_NUMBER_ID, DISPLAY_PHONE, "SpaGreen Wellness", "TIER_10K", "GREEN"],
    [SECOND_PHONE_NUMBER_ID, "+1 415 555 0177", "SpaGreen Bookings", "TIER_1K", "YELLOW"],
  ] as const) {
    await prisma.whatsappPhoneNumber.upsert({
      where: { phone_number_id: phoneId },
      create: {
        waba_id_fk: waba.id,
        phone_number_id: phoneId,
        display_phone: phone,
        verified_name: name,
        quality_rating: quality,
        messaging_limit_tier: tier,
        code_verification_status: "VERIFIED",
        name_status: "APPROVED",
        account_mode: "LIVE",
        created_at: dayStart(126),
      },
      update: {},
    })
  }

  // ── Channel accounts ──────────────────────────────────────────────────────
  const account = async (
    channel: "whatsapp" | "instagram" | "messenger" | "sms" | "email" | "whatsapp_qr",
    data: Omit<Prisma.ChannelAccountUncheckedCreateInput, "workspace_id" | "channel">
  ): Promise<number> => {
    const existing = await prisma.channelAccount.findFirst({
      where: { workspace_id: workspaceId, channel, display_name: data.display_name },
      select: { id: true },
    })
    if (existing) return existing.id
    const created = await prisma.channelAccount.create({
      data: { workspace_id: workspaceId, channel, ...data },
      select: { id: true },
    })
    return created.id
  }

  const whatsappAccountId = await account("whatsapp", {
    provider: "meta",
    display_name: "SpaGreen Wellness (WhatsApp)",
    phone_number_id: PHONE_NUMBER_ID,
    business_account_id: WABA_ID,
    credentials: encryptJson({ access_token: `EAADEMO${fakeToken(rand, 48)}` }),
    status: "active",
    meta_json: { display_phone_number: DISPLAY_PHONE, quality_rating: "GREEN" },
    created_at: dayStart(126),
  })

  const instagramAccountId = await account("instagram", {
    provider: "meta",
    display_name: "@spagreenwellness",
    credentials: encryptJson({ page_access_token: `IGQV${fakeToken(rand, 44)}` }),
    status: "active",
    meta_json: {
      instagram_page_id: "17841405309211844",
      page_id: "102938475610293",
      username: "spagreenwellness",
      followers_count: 18422,
    },
    created_at: dayStart(119),
  })

  const messengerAccountId = await account("messenger", {
    provider: "meta",
    display_name: "SpaGreen Wellness (Page)",
    credentials: encryptJson({ page_access_token: `EAAP${fakeToken(rand, 44)}` }),
    status: "active",
    meta_json: { page_id: "102938475610293", page_name: "SpaGreen Wellness" },
    created_at: dayStart(119),
  })

  const smsAccountId = await account("sms", {
    provider: "twilio",
    display_name: "SpaGreen SMS (Twilio)",
    credentials: encryptJson({
      account_sid: `AC${fakeId(rand, 32)}`,
      auth_token: fakeId(rand, 32),
      from: "+14155550188",
    }),
    status: "active",
    meta_json: { from: "+1 415 555 0188", region: "us1" },
    created_at: dayStart(97),
  })

  const emailAccountId = await account("email", {
    provider: "smtp",
    display_name: "care@spagreen.net",
    credentials: encryptJson({ host: "smtp.mailgun.org", username: "care@spagreen.net" }),
    status: "active",
    meta_json: { from_name: "SpaGreen Wellness", from_email: "care@spagreen.net" },
    created_at: dayStart(97),
  })

  const qrAccountId = await account("whatsapp_qr", {
    provider: "baileys",
    display_name: "SpaGreen Front Desk (QR)",
    status: "active",
    meta_json: { linked_device: "Chrome (Mac OS)" },
    created_at: dayStart(34),
  })

  // ── QR session (linked, open, warmed up) ──────────────────────────────────
  const qrSession = await prisma.whatsappQrSession.findUnique({
    where: { channel_account_id: qrAccountId },
  })
  if (!qrSession) {
    const connectedAt = dayStart(34)
    connectedAt.setHours(9, 12, 0, 0)
    await prisma.whatsappQrSession.create({
      data: {
        workspace_id: workspaceId,
        channel_account_id: qrAccountId,
        status: "open",
        wa_jid: "14155550163@s.whatsapp.net",
        wa_lid: "84729183746251@lid",
        phone_e164: "+14155550163",
        push_name: "SpaGreen Front Desk",
        platform: "smba",
        device_json: { platform: "smba", device_manufacturer: "Apple", os_version: "17.5.1" },
        connected_at: connectedAt,
        last_seen_at: new Date(Date.now() - 4 * 60_000),
        consented_at: connectedAt,
        consented_by: ownerId,
        // Past the 14-day warmup, so the full daily cap applies.
        pacing_json: {
          dailyCap: 500,
          warmupDays: 14,
          warmupDay1Cap: 30,
          minDelayMs: 8000,
          maxDelayMs: 25000,
          typingSimulation: true,
          quietHours: [22, 8],
          verifyDailyCap: 1000,
        },
        owner_id: `gateway-demo-${fakeId(rand, 6)}`,
        owner_seen_at: new Date(Date.now() - 42_000),
        created_at: connectedAt,
      },
    })
  }

  // ── Template library ──────────────────────────────────────────────────────
  const templates: DemoChannels["templates"] = []
  for (const tpl of TEMPLATES) {
    let row = await prisma.whatsappTemplate.findFirst({
      where: { workspace_id: workspaceId, name: tpl.name, language: tpl.language },
    })
    if (!row) {
      const createdAt = dayStart(tpl.createdDaysAgo)
      row = await prisma.whatsappTemplate.create({
        data: {
          workspace_id: workspaceId,
          waba_id: WABA_ID,
          name: tpl.name,
          language: tpl.language,
          category: tpl.category,
          status: tpl.status,
          components: tpl.components,
          rejection_reason: tpl.rejection_reason ?? null,
          meta_template_id: tpl.status === "PENDING" ? null : fakeId(rand, 15),
          created_at: createdAt,
        },
      })
      await prisma.whatsappTemplateSubmission.create({
        data: {
          template_id: row.id,
          user_id: ownerId,
          action: "create",
          payload: { name: tpl.name, language: tpl.language, category: tpl.category },
          created_at: createdAt,
        },
      })
      if (tpl.status !== "PENDING") {
        await prisma.whatsappTemplateSubmission.create({
          data: {
            template_id: row.id,
            user_id: null,
            action: tpl.status === "REJECTED" ? "rejected" : tpl.status.toLowerCase(),
            payload: {
              status: tpl.status,
              ...(tpl.rejection_reason ? { reason: tpl.rejection_reason } : {}),
            },
            created_at: new Date(createdAt.getTime() + 3 * 60 * 60 * 1000),
          },
        })
      }
    }
    if (tpl.status === "APPROVED") {
      templates.push({ id: row.id, name: row.name, language: row.language })
    }
  }

  // ── Auto replies ──────────────────────────────────────────────────────────
  const autoReplyCount = await prisma.whatsappAutoReply.count({ where: { workspace_id: workspaceId } })
  if (autoReplyCount === 0) {
    await prisma.whatsappAutoReply.createMany({
      data: [
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "welcome",
          match_mode: "contains",
          keywords: [],
          response_kind: "text",
          payload_json: {
            body: "Welcome to SpaGreen Wellness 🌿 I'm Aria. I can book treatments, check prices or pass you to the team — what would you like?",
          },
          enabled: true,
          priority: 100,
        },
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "keyword",
          match_mode: "contains",
          keywords: ["price", "prices", "how much", "cost", "menu"],
          response_kind: "text",
          payload_json: {
            body: "Our most-booked treatments:\n• Swedish Massage · 60 min · $95\n• Deep Tissue · 60 min · $120\n• Hot Stone · 75 min · $140\n• Signature Glow Facial · 60 min · $115\n\nFull menu: spagreen.net/menu",
          },
          enabled: true,
          priority: 90,
        },
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "keyword",
          match_mode: "contains",
          keywords: ["book", "booking", "appointment", "reserve"],
          response_kind: "flow",
          payload_json: { flow_name: "booking_flow", cta: "Book a treatment" },
          enabled: true,
          priority: 85,
        },
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "keyword",
          match_mode: "exact",
          keywords: ["stop", "unsubscribe"],
          response_kind: "text",
          payload_json: {
            body: "You're unsubscribed from SpaGreen marketing messages. We'll still confirm bookings you make. Reply START to opt back in.",
          },
          enabled: true,
          priority: 120,
        },
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "out_of_hours",
          match_mode: "contains",
          keywords: [],
          schedule_json: {
            timezone: "America/Los_Angeles",
            hours: {
              mon: ["09:00", "20:00"],
              tue: ["09:00", "20:00"],
              wed: ["09:00", "20:00"],
              thu: ["09:00", "21:00"],
              fri: ["09:00", "21:00"],
              sat: ["10:00", "18:00"],
              sun: ["10:00", "16:00"],
            },
          },
          response_kind: "text",
          payload_json: {
            body: "Thanks for messaging SpaGreen 🌙 We're closed right now. The team replies from 9am PT — or book any time at spagreen.net/book.",
          },
          enabled: true,
          priority: 80,
        },
        {
          workspace_id: workspaceId,
          channel_account_id: whatsappAccountId,
          trigger_type: "away",
          match_mode: "contains",
          keywords: [],
          response_kind: "text",
          payload_json: {
            body: "All our therapists are with guests right now — we'll be back to you within the hour 💚",
          },
          enabled: false,
          priority: 70,
        },
      ],
    })
  }

  // ── Site widget ───────────────────────────────────────────────────────────
  const widget = await prisma.whatsappWidget.findFirst({ where: { workspace_id: workspaceId } })
  if (!widget) {
    await prisma.whatsappWidget.create({
      data: {
        workspace_id: workspaceId,
        name: "spagreen.net — site-wide",
        widget_key: fakeToken(rand, 32),
        phone_number_id: PHONE_NUMBER_ID,
        display_phone: DISPLAY_PHONE,
        prefilled_message: "Hi SpaGreen! I'd like to book a treatment.",
        greeting_message: "Hi there 👋 Ask us anything — we usually reply in a few minutes.",
        agent_name: "Maya from SpaGreen",
        agent_avatar_color: "#0f766e",
        button_color: "#25D366",
        position: "bottom_right",
        allowed_domains: ["spagreen.net", "www.spagreen.net", "shop.spagreen.net"],
        working_hours_json: {
          timezone: "America/Los_Angeles",
          mon: ["09:00", "20:00"],
          tue: ["09:00", "20:00"],
          wed: ["09:00", "20:00"],
          thu: ["09:00", "21:00"],
          fri: ["09:00", "21:00"],
          sat: ["10:00", "18:00"],
          sun: ["10:00", "16:00"],
        },
        created_at: dayStart(88),
      },
    })
  }

  return {
    whatsappAccountId,
    instagramAccountId,
    messengerAccountId,
    smsAccountId,
    emailAccountId,
    qrAccountId,
    wabaId: WABA_ID,
    phoneNumberId: PHONE_NUMBER_ID,
    displayPhone: DISPLAY_PHONE,
    templates,
  }
}
