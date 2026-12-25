import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { listWebhookDeliveries } from "@/modules/automation/services/webhook-intake"

/**
 * Recent hits on this automation's public webhook URL — what the platform
 * sent, whether it was accepted, and why not when it wasn't. Drives the
 * builder's "Recent deliveries" inspector and its field-mapping hints.
 */

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const limit = Number(new URL(req.url).searchParams.get("limit") ?? 20)
  const deliveries = await listWebhookDeliveries(
    workspaceId,
    uuid,
    Number.isFinite(limit) ? limit : 20
  )
  return ok(deliveries)
})
