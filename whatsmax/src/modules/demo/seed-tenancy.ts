import type { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { dayStart, fakeToken, makeRand, type Rand } from "./support"

/**
 * The demo tenant itself: the Client row, the owner, the four teammates that
 * staff the inbox, one pending invitation, notification preferences and a
 * completed onboarding checklist.
 *
 * The owner is `client@spagreen.net` — the account every other demo seeder
 * hangs its data off, and the one `tests/helpers/db.ts` logs in as.
 */

export const DEMO_EMAIL = "client@spagreen.net"
export const DEMO_PASSWORD = "12345678"
export const DEMO_CLIENT_NAME = "SpaGreen Wellness"
export const DEMO_WORKSPACE_NAME = "SpaGreen Wellness"

/** Signed up four months ago, so the billing history has somewhere to start. */
export const TENANT_AGE_DAYS = 132

export interface DemoTenant {
  clientId: number
  ownerId: number
  workspaceId: number
  /** Owner first, then the teammates that handle conversations. */
  agentIds: number[]
  agents: { id: number; name: string; email: string }[]
  rand: Rand
}

const TEAM: {
  name: string
  email: string
  role: "administrator" | "staff"
  timezone: string
  joinedDaysAgo: number
  status: string
}[] = [
  {
    name: "Maya Rodríguez",
    email: "maya@spagreen.net",
    role: "administrator",
    timezone: "America/Los_Angeles",
    joinedDaysAgo: 118,
    status: "active",
  },
  {
    name: "Daniel Okafor",
    email: "daniel@spagreen.net",
    role: "staff",
    timezone: "America/Los_Angeles",
    joinedDaysAgo: 96,
    status: "active",
  },
  {
    name: "Priya Nair",
    email: "priya@spagreen.net",
    role: "staff",
    timezone: "Asia/Dubai",
    joinedDaysAgo: 61,
    status: "active",
  },
  {
    name: "Lucas Meyer",
    email: "lucas@spagreen.net",
    role: "staff",
    timezone: "Europe/Berlin",
    joinedDaysAgo: 24,
    status: "active",
  },
]

const ONBOARDING_STEPS = [
  "verify_email",
  "choose_plan",
  "connect_first_channel",
  "import_first_contacts",
  "send_first_message",
  "train_first_chatbot",
  "connect_first_social_account",
] as const

const NOTIFICATION_EVENTS = [
  "new_message",
  "mention",
  "campaign_completed",
  "automation_failed",
  "billing_failed",
] as const

export async function seedTenancy(prisma: PrismaClient): Promise<DemoTenant> {
  const rand = makeRand(20260919)
  const password = await bcrypt.hash(DEMO_PASSWORD, 10)
  const signedUpAt = dayStart(TENANT_AGE_DAYS)

  // ── Client tenant ─────────────────────────────────────────────────────────
  let client = await prisma.client.findFirst({ where: { email: DEMO_EMAIL } })
  if (!client) {
    client = await prisma.client.create({
      data: {
        name: DEMO_CLIENT_NAME,
        email: DEMO_EMAIL,
        phone: "+14155550100",
        address: "1180 Sutter Street, San Francisco, CA 94109, United States",
        tagline: "Premium spa & wellness, one conversation at a time",
        support_email: "care@spagreen.net",
        primary_color: "#0f766e",
        status: "active",
        base_currency: "USD",
        currency_symbol: "$",
        currency_position: "before",
        created_at: signedUpAt,
      },
    })
  }

  // ── Owner ─────────────────────────────────────────────────────────────────
  const owner = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    // Verified up front (UserSeeder/DemoSeeder call markEmailAsVerified) — the
    // client area sits behind the `verified` gate.
    create: {
      name: "Amara Whitfield",
      email: DEMO_EMAIL,
      password,
      role: "client",
      client_role: "administrator",
      client_id: client.id,
      status: "active",
      timezone: "America/Los_Angeles",
      locale: "en",
      display_currency: "USD",
      email_verified_at: signedUpAt,
      created_at: signedUpAt,
    },
    update: { client_id: client.id },
  })
  await prisma.user.updateMany({
    where: { id: owner.id, email_verified_at: null },
    data: { email_verified_at: signedUpAt },
  })

  // ── Workspace ─────────────────────────────────────────────────────────────
  let workspace = await prisma.workspace.findFirst({ where: { owner_id: owner.id } })
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: DEMO_WORKSPACE_NAME,
        owner_id: owner.id,
        client_id: client.id,
        default_locale: "en",
        currency_code: "USD",
        created_at: signedUpAt,
      },
    })
  } else if (workspace.client_id !== client.id) {
    workspace = await prisma.workspace.update({
      where: { id: workspace.id },
      data: { client_id: client.id },
    })
  }
  await prisma.user.update({ where: { id: owner.id }, data: { workspace_id: workspace.id } })
  await prisma.workspaceUser.upsert({
    where: { workspace_id_user_id: { workspace_id: workspace.id, user_id: owner.id } },
    create: { workspace_id: workspace.id, user_id: owner.id, role: "owner" },
    update: { role: "owner" },
  })

  // ── Teammates ─────────────────────────────────────────────────────────────
  const agents: { id: number; name: string; email: string }[] = [
    { id: owner.id, name: owner.name, email: owner.email },
  ]
  for (const member of TEAM) {
    const joinedAt = dayStart(member.joinedDaysAgo)
    const user = await prisma.user.upsert({
      where: { email: member.email },
      create: {
        name: member.name,
        email: member.email,
        password,
        role: "client",
        client_role: member.role === "administrator" ? "administrator" : "staff",
        client_id: client.id,
        workspace_id: workspace.id,
        status: member.status,
        timezone: member.timezone,
        locale: "en",
        email_verified_at: joinedAt,
        created_at: joinedAt,
      },
      update: { client_id: client.id, workspace_id: workspace.id },
    })
    await prisma.workspaceUser.upsert({
      where: { workspace_id_user_id: { workspace_id: workspace.id, user_id: user.id } },
      create: {
        workspace_id: workspace.id,
        user_id: user.id,
        role: member.role,
        created_at: joinedAt,
      },
      update: { role: member.role },
    })
    agents.push({ id: user.id, name: user.name, email: user.email })
  }

  // ── One invitation still outstanding ──────────────────────────────────────
  const pendingEmail = "rowan@spagreen.net"
  const invited = await prisma.invitation.findFirst({
    where: { email: pendingEmail, client_id: client.id },
  })
  if (!invited) {
    const sentAt = dayStart(3)
    await prisma.invitation.create({
      data: {
        client_id: client.id,
        email: pendingEmail,
        role: "client",
        client_role: "staff",
        token: fakeToken(rand, 64),
        invited_by: owner.id,
        expires_at: new Date(sentAt.getTime() + 7 * 24 * 60 * 60 * 1000),
        created_at: sentAt,
      },
    })
  }

  // ── Onboarding checklist + notification preferences ───────────────────────
  for (const [index, step] of ONBOARDING_STEPS.entries()) {
    const completedAt = dayStart(TENANT_AGE_DAYS - index)
    await prisma.onboardingStep.upsert({
      where: { user_id_step: { user_id: owner.id, step } },
      create: {
        user_id: owner.id,
        step,
        completed: true,
        completed_at: completedAt,
        created_at: completedAt,
      },
      update: {},
    })
  }

  for (const agent of agents) {
    for (const event of NOTIFICATION_EVENTS) {
      for (const channel of ["mail", "web_push"] as const) {
        // `new_message/mail` is not an offered preference (see notification-types.ts).
        if (event === "new_message" && channel === "mail") continue
        await prisma.notificationPreference.upsert({
          where: {
            user_id_channel_event: { user_id: agent.id, channel, event },
          },
          create: {
            user_id: agent.id,
            channel,
            event,
            // Everyone keeps the noisy ones on except push for billing.
            enabled: !(channel === "web_push" && event === "billing_failed"),
          },
          update: {},
        })
      }
    }
  }

  return {
    clientId: client.id,
    ownerId: owner.id,
    workspaceId: workspace.id,
    agentIds: agents.map((a) => a.id),
    agents,
    rand,
  }
}
