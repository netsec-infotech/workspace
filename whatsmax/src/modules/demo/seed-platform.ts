import type { Prisma, PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { randomUUID } from "crypto"
import { encryptJson } from "../../lib/crypto"
import { activityAt, dayAt, dayStart, fakeId, recentDayOffset, type Rand } from "./support"

/**
 * The rest of the platform, seen from the admin side: seven more tenants with
 * their own subscriptions, invoices and a slice of messaging traffic, plus the
 * admin team, the CMS pages, the inbox of contact-form messages and the audit
 * trails.
 *
 * Without these the admin dashboard is a single-tenant chart. With them MRR,
 * plan distribution, churn, revenue-by-day and "top workspaces by AI cost" all
 * have something real to compute from — and every invoice's amount is the plan
 * price with that country's VAT actually added, not a rounded guess.
 */

interface TenantSpec {
  company: string
  person: string
  email: string
  country: string
  /** VAT applied to invoices for this country, in percent. */
  vatPercent: number
  currency: string
  plan: "free" | "starter" | "pro" | "business"
  cycle: "month" | "year"
  status: "active" | "trialing" | "cancelled" | "past_due"
  signedUpDaysAgo: number
  gateway: string
  seats: number
  contacts: number
  conversations: number
  aiRuns: number
}

const TENANTS: TenantSpec[] = [
  {
    company: "Northwind Dental Group",
    person: "Dr. Helena Park",
    email: "helena@northwinddental.example",
    country: "US",
    vatPercent: 0,
    currency: "USD",
    plan: "business",
    cycle: "year",
    status: "active",
    signedUpDaysAgo: 412,
    gateway: "stripe",
    seats: 6,
    contacts: 44,
    conversations: 22,
    aiRuns: 68,
  },
  {
    company: "Bramble & Vine Florists",
    person: "Tom Ashby",
    email: "tom@brambleandvine.example",
    country: "GB",
    vatPercent: 20,
    currency: "GBP",
    plan: "starter",
    cycle: "month",
    status: "active",
    signedUpDaysAgo: 286,
    gateway: "stripe",
    seats: 2,
    contacts: 26,
    conversations: 14,
    aiRuns: 22,
  },
  {
    company: "Alpenblick Reisen",
    person: "Katrin Vogel",
    email: "katrin@alpenblick.example",
    country: "DE",
    vatPercent: 19,
    currency: "EUR",
    plan: "pro",
    cycle: "month",
    status: "active",
    signedUpDaysAgo: 203,
    gateway: "paypal",
    seats: 4,
    contacts: 38,
    conversations: 19,
    aiRuns: 51,
  },
  {
    company: "Coastline Fitness",
    person: "Beau Larkin",
    email: "beau@coastlinefitness.example",
    country: "AU",
    vatPercent: 10,
    currency: "USD",
    plan: "pro",
    cycle: "year",
    status: "active",
    signedUpDaysAgo: 168,
    gateway: "stripe",
    seats: 3,
    contacts: 31,
    conversations: 16,
    aiRuns: 34,
  },
  {
    company: "Maison Perrin Traiteur",
    person: "Inès Perrin",
    email: "ines@maisonperrin.example",
    country: "FR",
    vatPercent: 20,
    currency: "EUR",
    plan: "starter",
    cycle: "month",
    status: "past_due",
    signedUpDaysAgo: 121,
    gateway: "stripe",
    seats: 2,
    contacts: 19,
    conversations: 9,
    aiRuns: 11,
  },
  {
    company: "Halcyon Tutoring",
    person: "Femi Ikeda",
    email: "femi@halcyontutoring.example",
    country: "GB",
    vatPercent: 20,
    currency: "GBP",
    plan: "pro",
    cycle: "month",
    status: "trialing",
    signedUpDaysAgo: 9,
    gateway: "stripe",
    seats: 1,
    contacts: 12,
    conversations: 6,
    aiRuns: 7,
  },
  {
    company: "Riverbend Auto Care",
    person: "Hector Delgado",
    email: "hector@riverbendauto.example",
    country: "US",
    vatPercent: 0,
    currency: "USD",
    plan: "starter",
    cycle: "month",
    status: "cancelled",
    signedUpDaysAgo: 331,
    gateway: "razorpay",
    seats: 2,
    contacts: 22,
    conversations: 11,
    aiRuns: 14,
  },
]

const TENANT_MESSAGES: [string, string][] = [
  ["Hi, are you open on Saturday?", "We are — 9am to 4pm. Would you like me to book you in?"],
  ["Can I change my appointment?", "Of course. What day suits you better?"],
  ["How much do you charge?", "Our standard service starts at $80. Happy to send the full list."],
  ["Do you take card payments?", "We do — card, Apple Pay and bank transfer."],
  ["Where are you based?", "We're at 42 Riverside Way. There's free parking behind the building."],
  ["Is my order ready?", "It is — ready for collection until 6pm today."],
  ["Can someone call me back?", "Absolutely, we'll ring you within the hour."],
]

const ADMIN_TEAM = [
  { name: "Noor Haddad", email: "noor@whatsmax.app", role: "admin", status: "ACTIVE" },
  { name: "Erik Lindqvist", email: "erik@whatsmax.app", role: "support", status: "ACTIVE" },
  { name: "Tomás Reyes", email: "tomas@whatsmax.app", role: "support", status: "SUSPENDED" },
]

const CMS_PAGES = [
  {
    slug: "terms",
    title: "Terms of Service",
    meta_description: "The terms that govern your use of WhatsMax.",
    content:
      "<h2>1. Agreement</h2><p>By creating an account you agree to these terms. If you are using WhatsMax on behalf of an organisation, you confirm you may bind that organisation.</p><h2>2. Your account</h2><p>You are responsible for everything that happens under your account, including messages sent by automations you configure.</p><h2>3. Acceptable use</h2><p>You may not use WhatsMax to send unsolicited messages, to impersonate anyone, or in breach of the WhatsApp Business Messaging Policy.</p><h2>4. Billing</h2><p>Plans renew automatically until cancelled. Cancelling stops the next renewal; it does not refund the current period.</p><h2>5. Termination</h2><p>We may suspend an account that puts our platform or our messaging providers at risk, and will tell you why.</p>",
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    meta_description: "What WhatsMax collects, why, and how long we keep it.",
    content:
      "<h2>What we collect</h2><p>Account details you give us, the contacts and messages you store in your workspace, and technical logs needed to run the service.</p><h2>Why</h2><p>To deliver messages you ask us to send, to bill you, and to keep the platform secure.</p><h2>Processors</h2><p>Meta (WhatsApp Cloud API), your chosen SMS gateway, your chosen payment gateway and your chosen AI provider.</p><h2>Retention</h2><p>Conversation data lives for as long as your workspace does. Deleting a workspace deletes its messages within 30 days.</p><h2>Your rights</h2><p>You can export or delete your workspace data at any time from Settings → Data export.</p>",
  },
  {
    slug: "refund-policy",
    title: "Refund Policy",
    meta_description: "When we refund, and how to ask.",
    content:
      "<h2>14-day guarantee</h2><p>If WhatsMax is not for you, tell us within 14 days of your first paid invoice and we will refund it in full.</p><h2>After 14 days</h2><p>We do not refund part-used months, but you can cancel at any time and keep access to the end of the period you have paid for.</p><h2>How to ask</h2><p>Open a support ticket from your dashboard, or email billing@whatsmax.app from your account address.</p>",
  },
  {
    slug: "about",
    title: "About WhatsMax",
    meta_description: "Why we build messaging software for small teams.",
    content:
      "<p>WhatsMax started because a five-person clinic was answering the same eight questions forty times a day across four apps.</p><p>We build one inbox for WhatsApp, Instagram, Messenger, SMS and email, with automations and an AI assistant that can be switched off the moment a person needs to take over.</p><p>We are a small, self-funded team. Support is answered by the people who wrote the code.</p>",
  },
]

const CONTACT_MESSAGES = [
  {
    name: "Priyanka Raman",
    email: "priyanka@brightlane.example",
    subject: "Agency pricing for 12 client workspaces",
    message:
      "Hi — we manage WhatsApp for 12 restaurant clients. Is there an agency tier, or do we buy 12 Business plans? Also: can we white-label the client login?",
    status: "new",
    daysAgo: 1,
  },
  {
    name: "Stefan Bauer",
    email: "stefan@bauerimmobilien.example",
    subject: "Does the WhatsApp number have to be new?",
    message:
      "We already use our business number on the WhatsApp Business app. If we connect it to the Cloud API, do we lose our chat history?",
    status: "new",
    daysAgo: 2,
  },
  {
    name: "Amelia Carter",
    email: "amelia.carter@example.com",
    subject: "Self-hosting question",
    message: "Can WhatsMax run entirely on our own server, including the queue workers and Redis?",
    status: "read",
    daysAgo: 6,
  },
  {
    name: "Jean-Luc Fontaine",
    email: "jl@fontaine-conseil.example",
    subject: "Invoice in EUR",
    message: "Our finance team needs invoices in euros with our VAT number on them. Possible?",
    status: "replied",
    daysAgo: 11,
  },
  {
    name: "Ola Nwosu",
    email: "ola@zestmarket.example",
    subject: "Shopify + WhatsApp abandoned cart",
    message:
      "Does the abandoned cart recovery work with Shopify Markets (multi-currency)? We sell in 3 currencies.",
    status: "replied",
    daysAgo: 19,
  },
]

export async function seedPlatform(
  prisma: PrismaClient,
  superAdminId: number,
  rand: Rand
): Promise<void> {
  await seedAdminTeam(prisma)
  await seedCmsPages(prisma)
  await seedContactMessages(prisma)
  await seedTenants(prisma, superAdminId, rand)
  await seedAuditTrails(prisma, superAdminId, rand)
}

async function seedAdminTeam(prisma: PrismaClient): Promise<void> {
  const password = await bcrypt.hash("12345678", 10)
  for (const member of ADMIN_TEAM) {
    const admin = await prisma.adminUser.upsert({
      where: { email: member.email },
      create: {
        name: member.name,
        email: member.email,
        password,
        status: member.status,
        created_at: dayStart(200),
      },
      update: {},
      select: { id: true },
    })
    const role = await prisma.role.findUnique({ where: { key: member.role }, select: { id: true } })
    if (role) {
      await prisma.adminRole.upsert({
        where: { admin_user_id_role_id: { admin_user_id: admin.id, role_id: role.id } },
        create: { admin_user_id: admin.id, role_id: role.id },
        update: {},
      })
    }
  }
}

async function seedCmsPages(prisma: PrismaClient): Promise<void> {
  for (const page of CMS_PAGES) {
    await prisma.cmsPage.upsert({
      where: { slug: page.slug },
      create: {
        slug: page.slug,
        title: page.title,
        content: page.content,
        meta_title: `${page.title} — WhatsMax`,
        meta_description: page.meta_description,
        published: true,
        layout: "marketing",
        created_at: dayStart(300),
      },
      update: {},
    })
  }
}

async function seedContactMessages(prisma: PrismaClient): Promise<void> {
  if ((await prisma.contactMessage.count()) > 0) return
  for (const m of CONTACT_MESSAGES) {
    await prisma.contactMessage.create({
      data: {
        name: m.name,
        email: m.email,
        subject: m.subject,
        message: m.message,
        status: m.status,
        ip_address: `198.51.100.${40 + m.daysAgo}`,
        created_at: dayAt(m.daysAgo, 11, 24),
      },
    })
  }
}

async function seedTenants(
  prisma: PrismaClient,
  superAdminId: number,
  rand: Rand
): Promise<void> {
  const password = await bcrypt.hash("12345678", 10)
  const plans = await prisma.plan.findMany()
  const planBySlug = new Map(plans.map((p) => [p.slug, p]))

  for (const spec of TENANTS) {
    const already = await prisma.user.findUnique({ where: { email: spec.email }, select: { id: true } })
    if (already) continue

    const signedUpAt = dayStart(spec.signedUpDaysAgo)
    const plan = planBySlug.get(spec.plan)
    if (!plan) continue

    const client = await prisma.client.create({
      data: {
        name: spec.company,
        email: spec.email,
        status: spec.status === "cancelled" ? "inactive" : "active",
        base_currency: spec.currency,
        currency_symbol: spec.currency === "GBP" ? "£" : spec.currency === "EUR" ? "€" : "$",
        currency_position: "before",
        created_at: signedUpAt,
      },
    })

    const owner = await prisma.user.create({
      data: {
        name: spec.person,
        email: spec.email,
        password,
        role: "client",
        client_role: "administrator",
        client_id: client.id,
        status: spec.status === "cancelled" ? "inactive" : "active",
        email_verified_at: signedUpAt,
        created_at: signedUpAt,
      },
    })

    const workspace = await prisma.workspace.create({
      data: {
        name: `${spec.company} Workspace`,
        owner_id: owner.id,
        client_id: client.id,
        default_locale: spec.country === "DE" ? "de" : spec.country === "FR" ? "fr" : "en",
        currency_code: spec.currency,
        created_at: signedUpAt,
      },
    })
    await prisma.user.update({ where: { id: owner.id }, data: { workspace_id: workspace.id } })
    await prisma.workspaceUser.create({
      data: { workspace_id: workspace.id, user_id: owner.id, role: "owner", created_at: signedUpAt },
    })

    // Extra seats, so "users per client" on the admin clients table varies.
    for (let s = 1; s < spec.seats; s++) {
      const seatUser = await prisma.user.create({
        data: {
          name: `${spec.company} Teammate ${s}`,
          email: `team${s}.${spec.email}`,
          password,
          role: "client",
          client_role: "staff",
          client_id: client.id,
          workspace_id: workspace.id,
          status: "active",
          email_verified_at: signedUpAt,
          created_at: dayStart(Math.max(1, spec.signedUpDaysAgo - s * 12)),
        },
      })
      await prisma.workspaceUser.create({
        data: { workspace_id: workspace.id, user_id: seatUser.id, role: "staff" },
      })
    }

    await seedTenantSubscription(prisma, owner.id, client.id, plan, spec, superAdminId, rand)
    await seedTenantTraffic(prisma, workspace.id, spec, rand)
  }
}

async function seedTenantSubscription(
  prisma: PrismaClient,
  userId: number,
  clientId: number,
  plan: { id: number; slug: string; price_cents: number; monthly_price_cents: number | null; yearly_price_cents: number | null },
  spec: TenantSpec,
  superAdminId: number,
  rand: Rand
): Promise<void> {
  const isYearly = spec.cycle === "year"
  const baseCents = isYearly
    ? (plan.yearly_price_cents ?? plan.price_cents)
    : (plan.monthly_price_cents ?? plan.price_cents)
  if (baseCents === 0) return

  const startsAt = dayStart(spec.signedUpDaysAgo)
  const trialEndsAt = dayStart(spec.signedUpDaysAgo - 14)
  const periodDays = isYearly ? 365 : 30
  const firstChargeOffset = spec.signedUpDaysAgo - 14

  // Charge dates, newest last, stopping at today.
  const chargeOffsets: number[] = []
  for (let offset = firstChargeOffset; offset > 0; offset -= periodDays) chargeOffsets.push(offset)
  const lastCharge = chargeOffsets[chargeOffsets.length - 1] ?? firstChargeOffset

  const cancelledAt = spec.status === "cancelled" ? dayStart(Math.max(2, lastCharge - 11)) : null

  const subscription = await prisma.subscription.create({
    data: {
      user_id: userId,
      plan_id: plan.id,
      status: spec.status,
      billing_cycle: spec.cycle,
      starts_at: startsAt,
      ends_at: cancelledAt,
      gateway: spec.gateway,
      gateway_subscription_id: `sub_${fakeId(rand, 24)}`,
      gateway_metadata: { customer: `cus_${fakeId(rand, 14)}` } as Prisma.InputJsonValue,
      // renews_at spans a year for annual plans, which is what makes the MRR
      // calculation normalise them to yearly/12.
      renews_at:
        spec.status === "cancelled"
          ? cancelledAt
          : dayStart(lastCharge - periodDays),
      trial_ends_at: trialEndsAt,
      created_at: startsAt,
    },
    select: { id: true },
  })

  if (spec.status === "trialing") return

  for (const [index, offset] of chargeOffsets.entries()) {
    if (cancelledAt && dayStart(offset).getTime() > cancelledAt.getTime()) break
    const taxCents = Math.round((baseCents * spec.vatPercent) / 100)
    const amountCents = baseCents + taxCents
    const isLast = index === chargeOffsets.length - 1
    const failed = spec.status === "past_due" && isLast

    // The one refund on the platform: a cancelled tenant gets its last
    // invoice back in full, so refunded_cents equals what was charged.
    const refunded = spec.status === "cancelled" && isLast

    await prisma.paymentTransaction.create({
      data: {
        subscription_id: subscription.id,
        user_id: userId,
        gateway: spec.gateway,
        gateway_transaction_id: `pi_${fakeId(rand, 24)}`,
        amount_cents: amountCents,
        currency_code: spec.currency,
        status: failed ? "failed" : refunded ? "refunded" : "succeeded",
        tax_amount_cents: taxCents,
        refunded_at: refunded ? cancelledAt : null,
        refunded_cents: refunded ? amountCents : null,
        refund_reason: refunded
          ? "Cancelled within the 14-day guarantee of the renewal."
          : null,
        payload: {
          invoice: `in_${fakeId(rand, 20)}`,
          plan: plan.slug,
          period: spec.cycle,
          subtotal_cents: baseCents,
          tax_percent: spec.vatPercent,
          tax_cents: taxCents,
          total_cents: amountCents,
          ...(failed ? { failure_code: "insufficient_funds" } : {}),
        } as Prisma.InputJsonValue,
        created_at: dayAt(offset, 7, 5),
      },
    })
  }

  // One admin-assigned plan, so the ClientSubscription path is exercised too.
  if (spec.plan === "business") {
    await prisma.clientSubscription.create({
      data: {
        client_id: clientId,
        plan_id: plan.id,
        billing_cycle: spec.cycle,
        starts_at: startsAt,
        ends_at: null,
        status: "active",
        assigned_by_admin_id: superAdminId,
        created_at: startsAt,
      },
    })
  }

  // Gateway webhooks behind those invoices.
  await prisma.billingEvent.createMany({
    data: chargeOffsets.slice(-3).map((offset) => ({
      gateway: spec.gateway,
      event_id: `evt_${fakeId(rand, 20)}`,
      event_type: spec.gateway === "paypal" ? "PAYMENT.SALE.COMPLETED" : "invoice.payment_succeeded",
      payload: { subscription: subscription.id, amount_cents: baseCents } as Prisma.InputJsonValue,
      processed_at: dayAt(offset, 7, 6),
      attempts: 1,
      created_at: dayAt(offset, 7, 5),
    })),
  })
}

/**
 * A slice of real traffic per tenant — enough for the platform-wide channel mix,
 * message volume and AI cost tables to mean something.
 */
async function seedTenantTraffic(
  prisma: PrismaClient,
  workspaceId: number,
  spec: TenantSpec,
  rand: Rand
): Promise<void> {
  const account = await prisma.channelAccount.create({
    data: {
      workspace_id: workspaceId,
      channel: "whatsapp",
      provider: "meta",
      display_name: `${spec.company} (WhatsApp)`,
      phone_number_id: fakeId(rand, 15),
      credentials: encryptJson({ access_token: `EAADEMO${fakeId(rand, 40)}` }),
      status: "active",
      created_at: dayStart(spec.signedUpDaysAgo),
    },
    select: { id: true },
  })

  const contacts: number[] = []
  for (let i = 0; i < spec.contacts; i++) {
    const createdAt = activityAt(rand, recentDayOffset(rand, Math.min(spec.signedUpDaysAgo, 118)))
    const contact = await prisma.contact.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        // Ofcom's drama range again — safe, and unique inside this workspace.
        phone_e164: `+44770090${String(500 + i).padStart(4, "0")}`,
        email: `guest${i + 1}@${spec.email.split("@")[1]}`,
        first_name: `Guest ${i + 1}`,
        last_name: spec.company.split(" ")[0],
        country: spec.country,
        opt_in_whatsapp: true,
        source: "website_widget",
        last_seen_at: createdAt,
        created_at: createdAt,
      },
      select: { id: true },
    })
    contacts.push(contact.id)
  }

  for (let i = 0; i < spec.conversations; i++) {
    const contactId = contacts[i % contacts.length]
    const openedAt = activityAt(rand, recentDayOffset(rand, 88))
    const [inbound, reply] = TENANT_MESSAGES[i % TENANT_MESSAGES.length]
    const replyAt = new Date(openedAt.getTime() + rand.int(3, 55) * 60_000)
    const resolved = rand.bool(0.7)

    const conversation = await prisma.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        channel_account_id: account.id,
        contact_id: contactId,
        status: resolved ? "resolved" : "open",
        assigned_to: "bot",
        first_response_at: replyAt,
        last_inbound_at: openedAt,
        last_message_at: replyAt,
        resolved_at: resolved ? new Date(replyAt.getTime() + 20 * 60_000) : null,
        unread_count: resolved ? 0 : 1,
        created_at: openedAt,
      },
      select: { id: true },
    })

    await prisma.message.createMany({
      data: [
        {
          conversation_id: conversation.id,
          direction: "in",
          channel: "whatsapp",
          type: "text",
          body: inbound,
          status: "delivered",
          sent_by: "human",
          sent_at: openedAt,
          created_at: openedAt,
        },
        {
          conversation_id: conversation.id,
          direction: "out",
          channel: "whatsapp",
          type: "text",
          body: reply,
          status: "read",
          sent_by: "bot",
          sent_at: replyAt,
          created_at: replyAt,
        },
      ],
    })
  }

  if (spec.aiRuns === 0) return
  const chatbot = await prisma.aiChatbot.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: `${spec.company} Assistant`,
      system_prompt: `You are the virtual assistant for ${spec.company}. Answer briefly and hand over to a person when you are unsure.`,
      tone: "professional",
      max_context_chunks: 5,
      channels: ["whatsapp"] as Prisma.InputJsonValue,
      enabled: true,
      created_at: dayStart(Math.min(spec.signedUpDaysAgo, 100)),
    },
    select: { id: true },
  })

  const runs: Prisma.AiRunCreateManyInput[] = []
  for (let i = 0; i < spec.aiRuns; i++) {
    const prompt = rand.int(160, 820)
    const completion = rand.int(40, 300)
    runs.push({
      chatbot_id: chatbot.id,
      prompt_tokens: prompt,
      completion_tokens: completion,
      // gpt-4o-mini list price: $0.15 / 1M prompt tokens, $0.60 / 1M
      // completion tokens. cost_cents is an integer, so a sub-cent run rounds
      // up to 1 — the same rule the demo workspace's runs use.
      cost_cents: Math.ceil((prompt * 0.00000015 + completion * 0.0000006) * 100),
      latency_ms: rand.int(380, 2800),
      model: "gpt-4o-mini",
      status: i % 31 === 0 ? "error" : "ok",
      created_at: activityAt(rand, recentDayOffset(rand, 88)),
    })
  }
  await prisma.aiRun.createMany({ data: runs })
}

/** Admin + integration audit trails. */
async function seedAuditTrails(
  prisma: PrismaClient,
  superAdminId: number,
  rand: Rand
): Promise<void> {
  if ((await prisma.auditLog.count()) > 0) return

  const actions: [string, string, string][] = [
    ["plan.updated", "Plan", "Changed the Pro plan's yearly price from $470 to $490."],
    ["client.impersonated", "Client", "Logged in as Bramble & Vine Florists to reproduce a template error."],
    ["coupon.created", "Coupon", "Created BLACKFRIDAY30 (30% off, one use per customer)."],
    ["settings.updated", "SystemSetting", "Changed the platform support email."],
    ["role.updated", "Role", "Granted the Support role access to view payments."],
    ["tax_rate.created", "TaxRate", "Added Germany VAT at 19%."],
    ["admin.created", "AdminUser", "Invited Erik Lindqvist as Support."],
    ["subscription.assigned", "ClientSubscription", "Assigned Northwind Dental Group the Business plan."],
    ["client.suspended", "Client", "Suspended Riverbend Auto Care after cancellation."],
    ["gateway.updated", "PaymentGatewayConfig", "Switched Stripe to live mode."],
  ]

  for (const [index, [action, type, description]] of actions.entries()) {
    await prisma.auditLog.create({
      data: {
        actor_admin_id: superAdminId,
        action,
        auditable_type: type,
        auditable_id: index + 1,
        new_values: { description } as Prisma.InputJsonValue,
        ip: `203.0.113.${10 + index}`,
        user_agent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36",
        url: `/admin/${action.split(".")[0]}s`,
        created_at: dayAt(recentDayOffset(rand, 60), rand.int(9, 18), rand.int(0, 59)),
      },
    })
  }

  const integrationActions = [
    ["meta_app", "update", "Rotated the Meta app secret."],
    ["storage_s3", "enable", "Enabled S3 storage and migrated the media disk."],
    ["openai", "test", "Connection test succeeded (gpt-4o-mini, 412ms)."],
    ["pusher", "update", "Updated the Pusher cluster to eu."],
    ["google_maps", "create", "Added the Google Places key used by lead scraping."],
    ["twilio", "disable", "Disabled the platform Twilio fallback."],
  ] as const

  for (const [index, [provider, action, description]] of integrationActions.entries()) {
    await prisma.integrationAuditLog.create({
      data: {
        admin_user_id: superAdminId,
        provider,
        action: action as never,
        diff_json: { description } as Prisma.InputJsonValue,
        ip: `203.0.113.${20 + index}`,
        user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/141.0 Safari/537.36",
        created_at: dayAt(recentDayOffset(rand, 45), rand.int(9, 18), rand.int(0, 59)),
      },
    })
  }
}
