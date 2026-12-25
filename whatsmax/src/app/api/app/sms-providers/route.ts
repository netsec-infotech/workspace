import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { smsProviderSchema } from "@/modules/broadcasting/schemas"
import {
  listSmsProviders,
  saveSmsProvider,
} from "@/modules/broadcasting/services/sms-provider-service"

/**
 * GET — SmsProviderController::index: every supported gateway with its field
 * definitions, configured/default state, sender id and MASKED credentials.
 */
export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  return ok({ providers: await listSmsProviders(workspaceId) })
})

/** POST — provider in the body; same merge-on-blank semantics as PUT /{provider}. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, smsProviderSchema)
  const result = await saveSmsProvider(workspaceId, data.provider, {
    sender_id: data.sender_id,
    default: data.default ?? data.is_default,
    credentials: data.credentials,
  })
  return created(result)
})
