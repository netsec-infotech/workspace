import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { generateWebhookSecret } from "@/lib/webhook-delivery"

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/app/webhooks/{id}/rotate-secret — mirrors
 * WebhookEndpointController@rotateSecret: issues a fresh `whsec_` secret and
 * returns it once. Deliveries signed with the old secret stop verifying.
 */
export const POST = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id: numericParam(id, "Webhook"), user_id: user.id },
    select: { id: true },
  })
  if (!endpoint) throw notFound("Webhook endpoint not found.")

  const secret = generateWebhookSecret()
  await prisma.webhookEndpoint.update({ where: { id: endpoint.id }, data: { secret } })

  return ok({ secret })
})
