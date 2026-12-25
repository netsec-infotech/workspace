import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { embeddedSignupSchema } from "@/modules/whatsapp/schemas"
import { runEmbeddedSignup } from "@/modules/whatsapp/services/embedded-signup"

/**
 * POST /api/app/whatsapp/embedded-signup
 * Port of WhatsappEmbeddedSignupController::store — exchange the Facebook Login
 * for Business auth code, persist the WABA + phone numbers, subscribe webhooks,
 * register phones and kick off an initial template sync.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, embeddedSignupSchema)

  const result = await runEmbeddedSignup({
    workspaceId,
    code: data.code,
    wabaId: data.waba_id,
    phoneNumberId: data.phone_number_id ?? null,
  })

  return ok(result)
})
