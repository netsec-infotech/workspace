import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { generateWebhookSecret } from "@/lib/webhook-delivery"
import { webhookCreateSchema } from "@/modules/developer/schemas"

export const GET = handler(async () => {
  const user = await requireUser()
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { user_id: user.id },
    orderBy: { id: "desc" },
    include: {
      deliveries: { orderBy: { id: "desc" }, take: 5 },
    },
  })
  return ok(
    endpoints.map((e) => ({
      id: e.id,
      url: e.url,
      description: e.description,
      events: (e.events as string[] | null) ?? [],
      enabled: e.enabled,
      created_at: e.created_at.toISOString(),
      recent_deliveries: e.deliveries.map((d) => ({
        id: d.id,
        event: d.event,
        response_status: d.response_status,
        attempts: d.attempts,
        delivered_at: d.delivered_at?.toISOString() ?? null,
        created_at: d.created_at.toISOString(),
      })),
    }))
  )
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { url, description, events, enabled } = await parseBody(req, webhookCreateSchema)

  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      user_id: user.id,
      url,
      description: description ?? null,
      events: events.length ? (events as string[]) : [],
      enabled,
      // WebhookEndpoint::generateSecret() — `whsec_` + 48 chars.
      secret: generateWebhookSecret(),
    },
  })

  return created({
    id: endpoint.id,
    url: endpoint.url,
    description: endpoint.description,
    events: (endpoint.events as string[] | null) ?? [],
    enabled: endpoint.enabled,
    // Shown once in the UI; never returned again.
    secret: endpoint.secret,
    created_at: endpoint.created_at.toISOString(),
  })
})
