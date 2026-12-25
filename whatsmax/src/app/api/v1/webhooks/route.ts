import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { generateWebhookSecret } from "@/lib/webhook-delivery"
import { iso } from "../_lib/resources"
import { webhookCreateSchema } from "../_lib/schemas"
import { v1Handler, parseInput } from "../_lib/http"

function format(ep: {
  id: number
  url: string
  events: unknown
  enabled: boolean
  description: string | null
  created_at: Date
}) {
  return {
    id: ep.id,
    url: ep.url,
    events: (ep.events as string[]) ?? [],
    enabled: ep.enabled,
    description: ep.description,
    created_at: iso(ep.created_at),
  }
}

/** GET /api/v1/webhooks — the token user's outbound webhook endpoints. */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req, "webhooks:write")
  const rows = await prisma.webhookEndpoint.findMany({
    where: { user_id: user.id },
    orderBy: { id: "desc" },
  })
  return ok({ data: rows.map(format) })
})

/** POST /api/v1/webhooks — register an endpoint (returns the signing secret once). */
export const POST = v1Handler(async (req) => {
  const { user } = await requireBearer(req, "webhooks:write")
  guardDemo()
  const data = await parseInput(req, webhookCreateSchema)

  const secret = generateWebhookSecret()
  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      user_id: user.id,
      url: data.url,
      events: (data.events ?? []) as string[],
      description: data.description ?? null,
      secret,
      enabled: true,
    },
  })

  return created({ ...format(endpoint), secret })
})
