import { randomBytes } from "node:crypto"
import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { PERMISSIONS, SYSTEM_ROLES, ROLE_SUPER_ADMIN } from "../src/lib/rbac-catalogue"
import { seedDemoData } from "../src/modules/demo/demo-seed"
import {
  PROVIDERS as INTEGRATION_PROVIDERS,
  slugsFor,
} from "../src/components/admin/config/integrations-catalog"

const prisma = new PrismaClient()

async function seedLocales() {
  const locales = [
    { code: "en", name: "English", native_name: "English", flag: "🇺🇸", is_default: true, sort_order: 0 },
    { code: "ar", name: "Arabic", native_name: "العربية", flag: "🇸🇦", is_rtl: true, sort_order: 1 },
    { code: "bn", name: "Bengali", native_name: "বাংলা", flag: "🇧🇩", sort_order: 2 },
    { code: "fr", name: "French", native_name: "Français", flag: "🇫🇷", sort_order: 3 },
    { code: "hi", name: "Hindi", native_name: "हिन्दी", flag: "🇮🇳", sort_order: 4 },
    { code: "es", name: "Spanish", native_name: "Español", flag: "🇪🇸", sort_order: 5 },
    { code: "pt", name: "Portuguese", native_name: "Português", flag: "🇵🇹", sort_order: 6 },
    { code: "de", name: "German", native_name: "Deutsch", flag: "🇩🇪", sort_order: 7 },
    { code: "zh", name: "Chinese", native_name: "中文", flag: "🇨🇳", sort_order: 8 },
    { code: "ru", name: "Russian", native_name: "Русский", flag: "🇷🇺", sort_order: 9 },
    { code: "ja", name: "Japanese", native_name: "日本語", flag: "🇯🇵", sort_order: 10 },
    { code: "ko", name: "Korean", native_name: "한국어", flag: "🇰🇷", sort_order: 11 },
    { code: "it", name: "Italian", native_name: "Italiano", flag: "🇮🇹", sort_order: 12 },
    { code: "tr", name: "Turkish", native_name: "Türkçe", flag: "🇹🇷", sort_order: 13 },
    { code: "id", name: "Indonesian", native_name: "Bahasa Indonesia", flag: "🇮🇩", sort_order: 14 },
    { code: "au", name: "English (AU)", native_name: "English (AU)", flag: "🇦🇺", sort_order: 15 },
    { code: "cn", name: "Chinese (Simplified)", native_name: "简体中文", flag: "🇨🇳", sort_order: 16 },
  ]
  for (const l of locales) {
    await prisma.locale.upsert({ where: { code: l.code }, create: l, update: l })
  }
}

async function seedCurrencies() {
  const currencies = [
    { code: "USD", symbol: "$", is_default: true },
    { code: "EUR", symbol: "€" },
    { code: "GBP", symbol: "£" },
    { code: "INR", symbol: "₹" },
    { code: "BDT", symbol: "৳" },
    { code: "AED", symbol: "د.إ" },
  ]
  for (const c of currencies) {
    await prisma.currency.upsert({ where: { code: c.code }, create: c, update: { symbol: c.symbol } })
  }
}

/**
 * Transactional email templates — port of Laravel's EmailTemplateSeeder.
 * Placeholders are `{{snake_case}}` tokens rendered by src/lib/mail-templates.ts.
 */
const EMAIL_TEMPLATES: {
  name: string
  slug: string
  subject: string
  content: string
  meta: { description: string; placeholders: string[] }
}[] = [
  // ── Auth ──────────────────────────────────────────────────────────────────
  {
    name: "Welcome",
    slug: "welcome",
    subject: "Welcome to {{app_name}}!",
    content:
      "<p>Hi {{user_name}},</p><p>Welcome to {{app_name}}! We're excited to have you on board.</p><p><a href=\"{{login_url}}\">Log in to your account</a></p><p>— The {{app_name}} Team</p>",
    meta: {
      description: "Sent when a new user registers.",
      placeholders: ["app_name", "user_name", "login_url"],
    },
  },
  {
    name: "Password Reset",
    slug: "reset_password",
    subject: "Reset your {{app_name}} password",
    content:
      "<p>Hello,</p><p>You requested a password reset. Click the link below to reset your password:</p><p><a href=\"{{reset_url}}\">Reset Password</a></p><p>This link expires in 60 minutes. If you did not request this, please ignore this email.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a user requests a password reset.",
      placeholders: ["app_name", "reset_url"],
    },
  },
  {
    name: "Email Verification",
    slug: "email_verification",
    subject: "Verify your {{app_name}} account",
    content:
      "<p>Hello,</p><p>Please verify your email address by clicking the link below:</p><p><a href=\"{{verification_url}}\">Verify Email</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent to verify a user's email address.",
      placeholders: ["app_name", "verification_url"],
    },
  },
  {
    name: "Magic Link Login",
    slug: "magic_link",
    subject: "Your magic login link for {{app_name}}",
    content:
      "<p>Hello,</p><p>Click the link below to log in to {{app_name}} (expires in {{expires_minutes}} minutes):</p><p><a href=\"{{magic_link_url}}\">Log in to {{app_name}}</a></p><p>If you did not request this, ignore this email.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a user requests a magic login link.",
      placeholders: ["app_name", "magic_link_url", "expires_minutes"],
    },
  },
  {
    name: "Team Invitation",
    slug: "team_invitation",
    subject: "You've been invited to join {{organization_name}}",
    content:
      "<p>Hello,</p><p>{{inviter_name}} has invited you to join {{organization_name}} on {{app_name}}.</p><p><a href=\"{{invitation_url}}\">Accept Invitation</a></p><p>This invitation expires in {{expires_days}} days.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a user is invited to join an organization.",
      placeholders: [
        "app_name",
        "inviter_name",
        "organization_name",
        "invitation_url",
        "expires_days",
      ],
    },
  },

  // ── Billing ───────────────────────────────────────────────────────────────
  {
    name: "Payment Failed",
    slug: "payment_failed",
    subject: "Payment Failed - Action Required",
    content:
      "<p>Hello {{user_name}},</p><p>Your payment of <strong>{{amount}} {{currency}}</strong> could not be processed.</p><p>Please update your payment method to avoid service interruption.</p><p><a href=\"{{billing_url}}\">Update Payment Method</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a subscription payment fails.",
      placeholders: ["app_name", "user_name", "amount", "currency", "billing_url"],
    },
  },
  {
    name: "Payment Success",
    slug: "payment_success",
    subject: "Payment Successful - {{app_name}}",
    content:
      "<p>Hello {{user_name}},</p><p>Your payment of <strong>{{amount}} {{currency}}</strong> was successful. Thank you for your subscription.</p><p><a href=\"{{billing_url}}\">View Billing</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a subscription payment succeeds.",
      placeholders: ["app_name", "user_name", "amount", "currency", "billing_url"],
    },
  },
  {
    name: "Subscription Started",
    slug: "subscription_started",
    subject: "Your {{plan_name}} subscription is now active",
    content:
      "<p>Hi {{user_name}},</p><p>Your <strong>{{plan_name}}</strong> subscription ({{billing_cycle}}ly billing) is now active as of {{starts_at}}.</p><p>Thank you for subscribing to {{app_name}}!</p><p>— The {{app_name}} Team</p>",
    meta: {
      description: "Sent when a new subscription becomes active.",
      placeholders: ["app_name", "user_name", "plan_name", "billing_cycle", "starts_at"],
    },
  },
  {
    name: "Subscription Confirmation",
    slug: "subscription_confirmation",
    subject: "Subscription Confirmed - {{plan_name}}",
    content:
      "<p>Hello {{user_name}},</p><p>Your subscription to <strong>{{plan_name}}</strong> has been confirmed.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent to confirm a subscription (checkout completed).",
      placeholders: ["app_name", "user_name", "plan_name"],
    },
  },
  {
    name: "Subscription Cancelled",
    slug: "subscription_cancelled",
    subject: "Your {{plan_name}} subscription has been cancelled",
    content:
      "<p>Hi {{user_name}},</p><p>Your <strong>{{plan_name}}</strong> subscription has been cancelled.</p><p>You will continue to have access until <strong>{{ends_at}}</strong>.</p><p>We hope to see you again. If you have any questions, feel free to reach out.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a subscription is cancelled.",
      placeholders: ["app_name", "user_name", "plan_name", "ends_at"],
    },
  },
  {
    name: "Subscription Renewed",
    slug: "subscription_renewed",
    subject: "Your {{plan_name}} subscription has been renewed",
    content:
      "<p>Hi {{user_name}},</p><p>Your <strong>{{plan_name}}</strong> subscription has been successfully renewed.</p><p>Amount charged: <strong>{{amount}} {{currency}}</strong></p><p>Next renewal: <strong>{{next_renewal}}</strong></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a subscription renews (invoice paid).",
      placeholders: [
        "app_name",
        "user_name",
        "plan_name",
        "amount",
        "currency",
        "next_renewal",
      ],
    },
  },
  {
    name: "Subscription Expired",
    slug: "subscription_expired",
    subject: "Your {{plan_name}} subscription has expired",
    content:
      "<p>Hi {{user_name}},</p><p>Your <strong>{{plan_name}}</strong> subscription on {{app_name}} has expired.</p><p>Renew your subscription to restore full access.</p><p><a href=\"{{billing_url}}\">Renew Subscription</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a subscription expires or becomes past due.",
      placeholders: ["app_name", "user_name", "plan_name", "billing_url"],
    },
  },
  {
    name: "Plan Changed",
    slug: "plan_changed",
    subject: "Your {{app_name}} plan has been updated",
    content:
      "<p>Hi {{user_name}},</p><p>Your subscription plan on {{app_name}} has been updated from <strong>{{old_plan}}</strong> to <strong>{{new_plan}}</strong>.</p><p><a href=\"{{billing_url}}\">View Billing</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a user's plan is changed.",
      placeholders: ["app_name", "user_name", "old_plan", "new_plan", "billing_url"],
    },
  },
  {
    name: "Trial Ending",
    slug: "trial_ending",
    subject: "Your {{plan_name}} trial ends in {{days_remaining}} day(s)",
    content:
      "<p>Hi {{user_name}},</p><p>Your free trial for the <strong>{{plan_name}}</strong> plan on {{app_name}} ends in <strong>{{days_remaining}} day(s)</strong> (on {{trial_ends_at}}).</p><p>Add a payment method now to keep uninterrupted access.</p><p><a href=\"{{billing_url}}\">Add Payment Method</a></p><p>— {{app_name}}</p>",
    meta: {
      description: "Sent when a user's trial is about to expire.",
      placeholders: [
        "app_name",
        "user_name",
        "plan_name",
        "days_remaining",
        "trial_ends_at",
        "billing_url",
      ],
    },
  },
  {
    name: "Weekly Digest",
    slug: "weekly_digest",
    subject: "Your {{app_name}} weekly digest — {{period}}",
    content:
      "<p>Hi {{user_name}},</p><p>Here is how <strong>{{workspace_name}}</strong> performed over {{period}}.</p><ul><li>Messages sent: <strong>{{messages_sent}}</strong></li><li>Campaign delivery rate: <strong>{{delivery_rate}}%</strong></li><li>Conversations opened: <strong>{{conversations_opened}}</strong></li><li>Conversations resolved: <strong>{{conversations_resolved}}</strong></li><li>AI runs: <strong>{{ai_runs}}</strong> ({{ai_tokens}} tokens, ${{ai_cost_usd}})</li><li>Top campaign: <strong>{{top_campaign}}</strong></li><li>Top chatbot: <strong>{{top_chatbot}}</strong></li></ul><p><a href=\"{{dashboard_url}}\">Open your dashboard</a></p><p>Don't want these? <a href=\"{{settings_url}}\">Turn the weekly digest off</a>.</p><p>— {{app_name}}</p>",
    meta: {
      description: "Weekly performance summary sent to workspace owners (Mondays).",
      placeholders: [
        "app_name",
        "user_name",
        "workspace_name",
        "period",
        "messages_sent",
        "delivery_rate",
        "conversations_opened",
        "conversations_resolved",
        "ai_runs",
        "ai_tokens",
        "ai_cost_usd",
        "top_campaign",
        "top_chatbot",
        "dashboard_url",
        "settings_url",
      ],
    },
  },

  // ── Support / Tickets ─────────────────────────────────────────────────────
  {
    name: "Support Ticket Created",
    slug: "support_ticket_created",
    subject: "Your support ticket #{{ticket_id}} has been received",
    content:
      "<p>Hi {{user_name}},</p><p>Thank you for reaching out! We have received your support ticket and our team will get back to you as soon as possible.</p><p><strong>Ticket Details</strong><br>Ticket ID: <strong>#{{ticket_id}}</strong><br>Subject: <strong>{{ticket_subject}}</strong><br>Priority: <strong>{{ticket_priority}}</strong><br>Status: <strong>Open</strong></p><p><a href=\"{{ticket_url}}\">View Your Ticket</a></p><p>— The {{app_name}} Support Team</p>",
    meta: {
      description: "Sent to the user when they submit a new support ticket.",
      placeholders: [
        "app_name",
        "user_name",
        "ticket_id",
        "ticket_subject",
        "ticket_priority",
        "ticket_url",
      ],
    },
  },
  {
    name: "New Support Ticket (Admin)",
    slug: "support_ticket_admin_new",
    subject: "New support ticket #{{ticket_id}} from {{user_name}}",
    content:
      "<p>A new support ticket has been submitted.</p><p><strong>Ticket Details</strong><br>Ticket ID: <strong>#{{ticket_id}}</strong><br>From: <strong>{{user_name}}</strong> ({{user_email}})<br>Subject: <strong>{{ticket_subject}}</strong><br>Priority: <strong>{{ticket_priority}}</strong></p><p><strong>Message:</strong><br>{{ticket_message}}</p><p><a href=\"{{ticket_url}}\">View &amp; Respond</a></p>",
    meta: {
      description: "Sent to admin users when a new support ticket is submitted.",
      placeholders: [
        "ticket_id",
        "user_name",
        "user_email",
        "ticket_subject",
        "ticket_priority",
        "ticket_message",
        "ticket_url",
      ],
    },
  },
  {
    name: "Support Ticket Reply (to Client)",
    slug: "support_ticket_reply_client",
    subject: "New reply on your ticket #{{ticket_id}}: {{ticket_subject}}",
    content:
      "<p>Hi {{user_name}},</p><p>Our support team has replied to your ticket <strong>#{{ticket_id}}</strong>.</p><p><strong>Reply from {{staff_name}}:</strong><br>{{reply_message}}</p><p><a href=\"{{ticket_url}}\">View &amp; Reply</a></p><p>— The {{app_name}} Support Team</p>",
    meta: {
      description: "Sent to the client when an admin posts a reply on their ticket.",
      placeholders: [
        "app_name",
        "user_name",
        "ticket_id",
        "ticket_subject",
        "staff_name",
        "reply_message",
        "ticket_url",
      ],
    },
  },
  {
    name: "Support Ticket Reply (to Admin)",
    slug: "support_ticket_reply_admin",
    subject: "Client replied on ticket #{{ticket_id}}: {{ticket_subject}}",
    content:
      "<p>A client has replied to support ticket <strong>#{{ticket_id}}</strong>.</p><p><strong>From:</strong> {{user_name}} ({{user_email}})<br><strong>Subject:</strong> {{ticket_subject}}</p><p><strong>Reply:</strong><br>{{reply_message}}</p><p><a href=\"{{ticket_url}}\">View &amp; Respond</a></p>",
    meta: {
      description: "Sent to admin users when a client posts a reply on a ticket.",
      placeholders: [
        "ticket_id",
        "user_name",
        "user_email",
        "ticket_subject",
        "reply_message",
        "ticket_url",
      ],
    },
  },
  {
    name: "Support Ticket Status Changed",
    slug: "support_ticket_status_changed",
    subject: "Your ticket #{{ticket_id}} status updated to {{new_status}}",
    content:
      "<p>Hi {{user_name}},</p><p>The status of your support ticket has been updated.</p><p><strong>Ticket:</strong> #{{ticket_id}} — {{ticket_subject}}<br><strong>New Status:</strong> <strong>{{new_status}}</strong></p><p><a href=\"{{ticket_url}}\">View Your Ticket</a></p><p>— The {{app_name}} Support Team</p>",
    meta: {
      description: "Sent to the client when an admin changes the status of their ticket.",
      placeholders: [
        "app_name",
        "user_name",
        "ticket_id",
        "ticket_subject",
        "new_status",
        "ticket_url",
      ],
    },
  },
]

async function seedEmailTemplates() {
  for (const t of EMAIL_TEMPLATES) {
    const existing = await prisma.template.findFirst({
      where: { slug: t.slug, type: "email" },
    })
    if (existing) {
      // Only refresh meta/placeholders — never overwrite an admin-customised
      // subject or body.
      await prisma.template.update({ where: { id: existing.id }, data: { meta: t.meta } })
    } else {
      await prisma.template.create({
        data: {
          name: t.name,
          slug: t.slug,
          subject: t.subject,
          type: "email",
          content: t.content,
          meta: t.meta,
          enabled: true,
        },
      })
    }
  }
}

/**
 * Pre-parity permission keys this seed used to create. None of them is checked
 * by any route any more (the catalogue is now Laravel's `PermissionSeeder`), so
 * they are removed to keep the role editor honest. Keys that survive into the
 * Laravel catalogue (view_clients, manage_settings, …) are not listed here.
 */
const LEGACY_PERMISSION_KEYS = [
  "manage_clients", "manage_plans", "view_payments", "manage_gateways", "manage_coupons", "manage_tax",
  "manage_locales", "view_ai", "manage_license", "view_audit", "manage_roles", "manage_admins",
  "manage_queue", "manage_landing", "manage_cms", "manage_email", "manage_support",
]

/** Mirrors Laravel PermissionSeeder + RoleSeeder. Catalogue: src/lib/rbac-catalogue.ts. */
async function seedRolesAndAdmin() {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      create: { ...p },
      update: { name: p.name, category: p.category, description: p.description },
    })
  }
  await prisma.permission.deleteMany({ where: { key: { in: LEGACY_PERMISSION_KEYS } } })

  // firstOrCreate semantics: never overwrite a role an operator has edited.
  const roles: Record<string, { id: number }> = {}
  for (const r of SYSTEM_ROLES) {
    roles[r.key] = await prisma.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, is_system: r.is_system },
      update: {},
      select: { id: true },
    })
  }
  const superRole = roles[ROLE_SUPER_ADMIN]

  // RoleSeeder: only Super Admin is given permissions (all of them); ADMIN and
  // SUPPORT start empty and are configured from Roles & Permissions.
  const allPerms = await prisma.permission.findMany({ select: { id: true } })
  await prisma.rolePermission.createMany({
    data: allPerms.map((perm) => ({ role_id: superRole.id, permission_id: perm.id })),
    skipDuplicates: true,
  })

  // The super-admin password is never a fixed default: set SEED_ADMIN_PASSWORD to
  // choose it, or let the seed generate a strong one and print it once. A shipped
  // default would mean every unattended install shares the same admin login.
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@example.com"
  const generated = !process.env.SEED_ADMIN_PASSWORD
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || randomBytes(15).toString("base64url")
  const password = await bcrypt.hash(adminPassword, 10)
  // Checked before the upsert so the log can tell "created, here is the password"
  // from "already there, password untouched".
  const existingAdmin = await prisma.adminUser.findUnique({
    where: { email: adminEmail },
    select: { id: true },
  })
  const admin = await prisma.adminUser.upsert({
    where: { email: adminEmail },
    create: { name: "Super Admin", email: adminEmail, password, status: "ACTIVE" },
    update: {},
  })
  await prisma.adminRole.upsert({
    where: { admin_user_id_role_id: { admin_user_id: admin.id, role_id: superRole.id } },
    create: { admin_user_id: admin.id, role_id: superRole.id },
    update: {},
  })
  if (generated && !existingAdmin) {
    console.log(`  ✓ Admin created: ${adminEmail}`)
    console.log(`    Password (shown once, store it now): ${adminPassword}`)
  } else if (generated) {
    console.log(`  ✓ Admin: ${adminEmail} (already existed — password unchanged)`)
  } else {
    console.log(`  ✓ Admin: ${adminEmail} / (SEED_ADMIN_PASSWORD)`)
  }
}

async function seedPlans() {
  const plans = [
    { name: "Free", slug: "free", price_cents: 0, monthly_price_cents: 0, yearly_price_cents: 0, trial_days: 0, sort_order: 0, features: ["1 workspace", "500 contacts", "1 channel"], limits: { contacts: 500, workspaces: 1 } },
    { name: "Starter", slug: "starter", price_cents: 1900, monthly_price_cents: 1900, yearly_price_cents: 19000, trial_days: 14, sort_order: 1, popular: true, features: ["3 workspaces", "5,000 contacts", "All channels", "Automation"], limits: { contacts: 5000, workspaces: 3 } },
    { name: "Pro", slug: "pro", price_cents: 4900, monthly_price_cents: 4900, yearly_price_cents: 49000, trial_days: 14, sort_order: 2, featured: true, features: ["10 workspaces", "50,000 contacts", "AI chatbots", "Priority support"], limits: { contacts: 50000, workspaces: 10 } },
    { name: "Business", slug: "business", price_cents: 9900, monthly_price_cents: 9900, yearly_price_cents: 99000, trial_days: 14, sort_order: 3, white_label_enabled: true, features: ["Unlimited workspaces", "Unlimited contacts", "White label", "Dedicated support"], limits: { contacts: null, workspaces: null } },
  ]
  for (const p of plans) {
    await prisma.plan.upsert({
      where: { slug: p.slug },
      create: { ...p, currency_code: "USD", interval: "month" },
      update: { ...p, currency_code: "USD" },
    })
  }
}

async function seedSettings() {
  const settings = [
    { key: "app.name", value: "WhatsMax", group: "general" },
    { key: "app.tagline", value: "Multi-channel messaging platform", group: "general" },
    { key: "app.support_email", value: "support@whatsmax.app", group: "general" },
  ]
  for (const s of settings) {
    await prisma.systemSetting.upsert({ where: { key: s.key }, create: s, update: { value: s.value } })
  }
  // OneSignal push (config/services.php `onesignal`): admin-editable, empty = disabled.
  // Only created, never overwritten, so an admin-entered value survives reseeding.
  const pushSettings = [
    { key: "onesignal.app_id", value: "", group: "push", is_secret: false },
    { key: "onesignal.rest_api_key", value: "", group: "push", is_secret: true },
  ]
  for (const s of pushSettings) {
    await prisma.systemSetting.upsert({ where: { key: s.key }, create: s, update: {} })
  }
}

/**
 * IntegrationConfigSeeder: one `live` row per catalogue provider so Admin →
 * Integrations starts with the full list. Local storage is enabled by default so
 * the app has a working disk. Never touches an existing row (including one saved
 * under a legacy slug by an earlier build).
 */
async function seedIntegrationConfigs() {
  for (const def of INTEGRATION_PROVIDERS) {
    const existing = await prisma.integrationConfig.findFirst({
      where: { provider: { in: slugsFor(def.provider) }, mode: "live" },
      select: { id: true },
    })
    if (existing) continue
    await prisma.integrationConfig.create({
      data: {
        provider: def.provider,
        label: def.label,
        mode: "live",
        enabled: def.provider === "storage_local",
      },
    })
  }
}

/**
 * Sample tenants, conversations, campaigns and admin team members, plus the AI
 * knowledge base and chatbot (DemoSeeder::seedAi).
 *
 * Opt-in only (SEED_DEMO_DATA=true). It creates additional login-able accounts
 * on a shared, documented password, which belongs on a showcase server
 * (APP_DEMO_MODE=true) and never on a production install.
 */
async function seedDemo() {
  if (process.env.SEED_DEMO_DATA !== "true") {
    console.log("  – Demo data skipped (set SEED_DEMO_DATA=true to seed sample tenants)")
    return
  }
  const demo = await seedDemoData(prisma)
  console.log(`  ✓ Demo client: ${demo.email} / ${demo.password} (workspace "SpaGreen Wellness")`)
  console.log("    Demo accounts share a known password — do not leave them on a production server.")
}

async function main() {
  console.log("Seeding…")
  await seedLocales()
  await seedCurrencies()
  await seedEmailTemplates()
  await seedRolesAndAdmin()
  await seedPlans()
  await seedSettings()
  await seedIntegrationConfigs()
  await seedDemo()
  console.log("Seed complete.")
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
