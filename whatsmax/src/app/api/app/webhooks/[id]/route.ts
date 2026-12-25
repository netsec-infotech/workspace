import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { webhookUpdateSchema } from "@/modules/developer/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function findEndpoint(userId: number, id: string) {
  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id: numericParam(id, "Webhook"), user_id: userId },
  })
  if (!endpoint) throw notFound("Webhook endpoint not found.")
  return endpoint
}

export const PUT = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params
  const endpoint = await findEndpoint(user.id, id)

  const { url, description, events, enabled } = await parseBody(req, webhookUpdateSchema)

  const updated = await prisma.webhookEndpoint.update({
    where: { id: endpoint.id },
    data: {
      url,
      description: description ?? null,
      events: events.length ? (events as string[]) : [],
      enabled,
    },
  })

  return ok({
    id: updated.id,
    url: updated.url,
    description: updated.description,
    events: (updated.events as string[] | null) ?? [],
    enabled: updated.enabled,
    created_at: updated.created_at.toISOString(),
  })
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params
  const endpoint = await findEndpoint(user.id, id)
  await prisma.webhookEndpoint.delete({ where: { id: endpoint.id } })
  return noContent()
})
