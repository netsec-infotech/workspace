import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"

type Ctx = { params: Promise<{ id: string }> }

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  perPage: z.coerce.number().int().min(1).max(100).optional().default(25),
})

export const GET = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  const { id } = await ctx.params
  const endpointId = numericParam(id, "Webhook")

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, user_id: user.id },
    select: { id: true, url: true },
  })
  if (!endpoint) throw notFound("Webhook endpoint not found.")

  const { page, perPage } = parseQuery(req, querySchema)

  const [total, deliveries] = await Promise.all([
    prisma.webhookDelivery.count({ where: { webhook_endpoint_id: endpointId } }),
    prisma.webhookDelivery.findMany({
      where: { webhook_endpoint_id: endpointId },
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok({
    endpoint,
    data: deliveries.map((d) => ({
      id: d.id,
      event: d.event,
      response_status: d.response_status,
      attempts: d.attempts,
      delivered_at: d.delivered_at?.toISOString() ?? null,
      created_at: d.created_at.toISOString(),
    })),
    total,
    page,
    perPage,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
  })
})
