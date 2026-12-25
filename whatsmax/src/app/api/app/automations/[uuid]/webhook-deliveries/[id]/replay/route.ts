import { handler, numericParam, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { replayDelivery } from "@/modules/automation/services/webhook-intake"

/**
 * Re-run a captured delivery against the current flow — the fastest way to
 * test a webhook automation with a real payload instead of a made-up one.
 * Signature and idempotency checks are skipped: this payload was already
 * authenticated when it first arrived.
 */

type Ctx = { params: Promise<{ uuid: string; id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid, id } = await ctx.params
  const result = await replayDelivery(workspaceId, uuid, numericParam(id, "Delivery"))
  return ok(result)
})
