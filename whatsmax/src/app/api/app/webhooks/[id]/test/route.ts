import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { sendTestWebhook, WEBHOOK_TEST_EVENT } from "@/lib/webhook-delivery"

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/app/webhooks/{id}/test — mirrors WebhookEndpointController@testDelivery:
 * queues a signed `test.ping` delivery to this endpoint. The deliverer skips
 * disabled endpoints, so a disabled endpoint's test shows up as never delivered.
 */
export const POST = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id: numericParam(id, "Webhook"), user_id: user.id },
    select: { id: true, enabled: true },
  })
  if (!endpoint) throw notFound("Webhook endpoint not found.")

  await sendTestWebhook(endpoint.id)
  return ok({ ok: true, event: WEBHOOK_TEST_EVENT, message: "Test webhook queued." })
})
