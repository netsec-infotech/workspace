import type { PrismaClient } from "@prisma/client"
import { seedAiDemoData } from "../ai/demo-seed"
import { DEMO_EMAIL, DEMO_PASSWORD, TENANT_AGE_DAYS, seedTenancy } from "./seed-tenancy"
import { seedChannels } from "./seed-channels"
import { seedContacts } from "./seed-contacts"
import { seedInbox } from "./seed-inbox"
import { seedLeads } from "./seed-leads"
import { seedEcommerce } from "./seed-ecommerce"
import { seedAutomations } from "./seed-automation"
import { seedBroadcasting } from "./seed-broadcasting"
import { seedSocial } from "./seed-social"
import { seedBilling } from "./seed-billing"
import { seedDeveloper } from "./seed-developer"
import { seedSupport } from "./seed-support"
import { seedMediaLibrary } from "./seed-library"
import { seedPlatform } from "./seed-platform"
import { seedNotifications } from "./seed-notifications"
import { seedUsageMeters } from "./seed-usage"

/**
 * Demo data for the whole product (DemoSeeder in the Laravel app).
 *
 * One workspace — SpaGreen Wellness, a San Francisco spa — carries every
 * module: channels, inbox, contacts, segments, campaigns, automations, AI,
 * leads, commerce, social, billing, support and the developer surface. Around
 * it sit seven more tenants so the admin side has a platform to report on.
 *
 * Three rules hold throughout:
 *
 *  1. Deterministic. Every seeder draws from a fixed-seed PRNG, so the same
 *     database comes out on every machine and the docs screenshots stay valid.
 *  2. Arithmetically honest. Derived values are computed from the rows that
 *     were written — campaign totals from recipients, lead scores from the real
 *     scorer, order totals from line items, usage meters from message counts —
 *     never typed in. Anything shown in the UI can be recomputed by hand.
 *  3. Idempotent. Each seeder checks for its own data first, so re-running
 *     `npm run db:seed` on a populated database changes nothing.
 *
 * Kept in its own module with no Next-only imports so `prisma/seed.ts` (run by
 * tsx) can pull it in directly.
 */

export { DEMO_EMAIL, DEMO_PASSWORD }

export async function seedDemoData(
  prisma: PrismaClient
): Promise<{ email: string; password: string; workspace_id: number }> {
  const tenant = await seedTenancy(prisma)
  const { workspaceId, ownerId, clientId, agents, rand } = tenant

  // Channels first: contacts, conversations and campaigns all reference them.
  const channels = await seedChannels(prisma, workspaceId, ownerId, rand)

  const audience = await seedContacts(prisma, workspaceId, ownerId, channels.qrAccountId, rand)
  await seedInbox(prisma, workspaceId, agents, audience.contacts, channels, rand)

  await seedLeads(prisma, workspaceId, agents, rand)
  await seedEcommerce(prisma, workspaceId, audience.contacts, rand)
  await seedAutomations(prisma, workspaceId, audience.contacts, rand)
  await seedBroadcasting(
    prisma,
    workspaceId,
    ownerId,
    channels,
    audience.segmentIds,
    audience.tagIds,
    rand
  )
  await seedSocial(prisma, workspaceId, rand)

  // AI knowledge base, the "Aria" chatbot and its usage log. Runs after the
  // inbox so they can be attributed to real conversations.
  await seedAiDemoData(prisma, workspaceId)

  await seedBilling(prisma, ownerId, clientId, TENANT_AGE_DAYS, rand)
  await seedDeveloper(prisma, ownerId, workspaceId, rand)
  await seedSupport(prisma, ownerId, agents[0].name, DEMO_EMAIL, rand)
  await seedMediaLibrary(prisma, workspaceId, rand)

  // The rest of the platform, for the admin dashboards.
  const superAdmin = await prisma.adminUser.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  })
  if (superAdmin) await seedPlatform(prisma, superAdmin.id, rand)

  // Derived last: both read the rows everything above wrote.
  await seedNotifications(prisma, workspaceId, ownerId, agents, rand)
  await seedUsageMeters(prisma, workspaceId)

  return { email: DEMO_EMAIL, password: DEMO_PASSWORD, workspace_id: workspaceId }
}
