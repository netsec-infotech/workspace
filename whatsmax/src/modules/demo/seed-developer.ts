import type { Prisma, PrismaClient } from "@prisma/client"
import { sha256 } from "../../lib/crypto"
import { activityAt, dayStart, fakeToken, recentDayOffset, type Rand } from "./support"

/**
 * The developer surface: three API tokens with different scopes, two outbound
 * webhook endpoints and the delivery log behind them (including the retries
 * that are still pending).
 *
 * Tokens are stored the way `src/lib/bearer.ts` stores them — sha256 of the
 * plaintext, abilities as a JSON string — so the rows are indistinguishable
 * from ones minted through the UI. The plaintext is discarded here, exactly as
 * it is in production: nobody can use these to call the API.
 */

const TOKENS = [
  {
    name: "Website booking form",
    abilities: ["contacts:write", "messages:write"],
    createdDaysAgo: 96,
    lastUsedHoursAgo: 3,
    expiresInDays: null,
  },
  {
    name: "Zapier — order sync",
    abilities: ["contacts:read", "contacts:write", "conversations:read", "analytics:read"],
    createdDaysAgo: 54,
    lastUsedHoursAgo: 19,
    expiresInDays: 275,
  },
  {
    name: "Reporting export (read-only)",
    abilities: ["analytics:read", "campaigns:read"],
    createdDaysAgo: 12,
    lastUsedHoursAgo: null,
    expiresInDays: 90,
  },
]

const ENDPOINTS = [
  {
    url: "https://hooks.spagreen.net/whatsmax/contacts",
    description: "Push new contacts into the clinic CRM",
    events: ["contact.created", "message.received"],
    enabled: true,
    createdDaysAgo: 88,
    deliveries: 46,
    failureRate: 0.08,
  },
  {
    url: "https://spagreen.app.n8n.cloud/webhook/campaign-finished",
    description: "n8n — post campaign results to Slack",
    events: ["campaign.completed"],
    enabled: true,
    createdDaysAgo: 37,
    deliveries: 14,
    failureRate: 0.21,
  },
  {
    url: "https://staging.spagreen.net/hooks/whatsmax",
    description: "Staging mirror (disabled while we rebuild it)",
    events: ["contact.created", "campaign.completed"],
    enabled: false,
    createdDaysAgo: 20,
    deliveries: 4,
    failureRate: 1,
  },
]

export async function seedDeveloper(
  prisma: PrismaClient,
  ownerId: number,
  workspaceId: number,
  rand: Rand
): Promise<void> {
  const existingTokens = await prisma.personalAccessToken.count({
    where: { tokenable_type: "App\\Models\\User", tokenable_id: ownerId },
  })
  if (existingTokens === 0) {
    for (const spec of TOKENS) {
      const createdAt = dayStart(spec.createdDaysAgo)
      await prisma.personalAccessToken.create({
        data: {
          tokenable_type: "App\\Models\\User",
          tokenable_id: ownerId,
          name: spec.name,
          token: sha256(fakeToken(rand, 40)),
          abilities: JSON.stringify(spec.abilities),
          last_used_at:
            spec.lastUsedHoursAgo === null
              ? null
              : new Date(Date.now() - spec.lastUsedHoursAgo * 3600_000),
          expires_at:
            spec.expiresInDays === null
              ? null
              : new Date(createdAt.getTime() + spec.expiresInDays * 86400_000),
          created_at: createdAt,
        },
      })
    }
  }

  if ((await prisma.webhookEndpoint.count({ where: { user_id: ownerId } })) > 0) return

  for (const spec of ENDPOINTS) {
    const endpoint = await prisma.webhookEndpoint.create({
      data: {
        user_id: ownerId,
        url: spec.url,
        secret: fakeToken(rand, 48),
        events: spec.events as unknown as Prisma.InputJsonValue,
        enabled: spec.enabled,
        description: spec.description,
        created_at: dayStart(spec.createdDaysAgo),
      },
      select: { id: true },
    })

    const rows: Prisma.WebhookDeliveryCreateManyInput[] = []
    for (let i = 0; i < spec.deliveries; i++) {
      const event = spec.events[i % spec.events.length]
      const at = activityAt(rand, recentDayOffset(rand, Math.min(spec.createdDaysAgo, 90)))
      const failed = rand.next() < spec.failureRate
      // A failed delivery is retried with exponential backoff; the attempt
      // count and the next retry time are consistent with each other.
      const attempts = failed ? rand.int(1, 4) : 1
      const nextRetryMinutes = failed ? [5, 25, 120, 600][Math.min(attempts - 1, 3)] : 0

      rows.push({
        webhook_endpoint_id: endpoint.id,
        event,
        payload: {
          event,
          workspace_id: workspaceId,
          data: { id: 1000 + i, occurred_at: at.toISOString() },
        } as Prisma.InputJsonValue,
        response_status: failed ? rand.pick([500, 502, 504, 403]) : 200,
        response_body: failed
          ? rand.pick([
              '{"error":"internal server error"}',
              "<html><head><title>502 Bad Gateway</title></head><body>502 Bad Gateway</body></html>",
              '{"message":"Signature verification failed"}',
            ])
          : '{"ok":true}',
        attempts,
        delivered_at: failed ? null : new Date(at.getTime() + rand.int(120, 2400)),
        next_retry_at:
          failed && attempts < 5 ? new Date(at.getTime() + nextRetryMinutes * 60_000) : null,
        created_at: at,
      })
    }
    await prisma.webhookDelivery.createMany({ data: rows })
  }

  // Inbound dedupe ledger — the rows the webhook intake writes so a retried
  // provider callback is not processed twice.
  if ((await prisma.inboundWebhookEvent.count()) === 0) {
    const rows: Prisma.InboundWebhookEventCreateManyInput[] = []
    for (let i = 0; i < 60; i++) {
      const at = activityAt(rand, recentDayOffset(rand, 25))
      rows.push({
        provider: rand.weighted([
          ["whatsapp", 6],
          ["instagram", 2],
          ["messenger", 2],
          ["whatsapp_qr", 2],
          ["shopify", 3],
          ["stripe", 1],
        ] as const),
        event_id: `evt_${fakeToken(rand, 24)}`,
        received_at: at,
        created_at: at,
      })
    }
    await prisma.inboundWebhookEvent.createMany({ data: rows, skipDuplicates: true })
  }
}
