import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { runManualConnect } from "@/modules/whatsapp/services/embedded-signup"

/**
 * POST /api/app/whatsapp/manual
 * Port of WhatsappEmbeddedSignupController@manual — connect a WABA with a WABA ID
 * + permanent System User token pasted from the user's own Meta App. Validates the
 * token against Graph, persists the WABA (per-WABA webhook verify token), wires
 * webhooks, syncs + registers phone numbers and returns the webhook URL + verify
 * token the user must paste into their Meta App.
 *
 * Meta object ids are numeric; rejecting anything else up front also keeps the
 * value safe to interpolate into Graph URLs.
 */
const metaId = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(64)
    .regex(/^\d+$/, `${label} must be numeric.`)

const manualSchema = z.object({
  waba_id: metaId("WABA ID"),
  access_token: z.string().trim().min(1, "Access token is required.").max(1024),
  phone_number_id: z
    .string()
    .trim()
    .max(64)
    .regex(/^\d*$/, "Phone number ID must be numeric.")
    .optional()
    .nullable(),
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, manualSchema)

  const result = await runManualConnect({
    workspaceId,
    wabaId: data.waba_id,
    accessToken: data.access_token,
    phoneNumberId: data.phone_number_id || null,
  })

  return ok(result)
})
