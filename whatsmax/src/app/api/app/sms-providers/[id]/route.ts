import { handler, parseBody, ok, noContent } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { smsProviderUpdateSchema } from "@/modules/broadcasting/schemas"
import {
  assertSmsProvider,
  removeSmsProvider,
  saveSmsProvider,
} from "@/modules/broadcasting/services/sms-provider-service"

// The segment is the provider slug (PUT/DELETE sms-gateways/{provider} in
// Laravel); DELETE also accepts a numeric row id for older callers.
type Ctx = { params: Promise<{ id: string }> }

/** PUT /api/app/sms-providers/{provider} — SmsProviderController::update. */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const provider = assertSmsProvider((await ctx.params).id)
  const data = await parseBody(req, smsProviderUpdateSchema)
  const result = await saveSmsProvider(workspaceId, provider, {
    sender_id: data.sender_id,
    default: data.default ?? data.is_default,
    credentials: data.credentials,
  })
  return ok(result)
})

/** DELETE /api/app/sms-providers/{provider} — SmsProviderController::destroy. */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  await removeSmsProvider(workspaceId, (await ctx.params).id)
  return noContent()
})
