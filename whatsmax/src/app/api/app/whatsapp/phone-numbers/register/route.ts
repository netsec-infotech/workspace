import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { metaAccessTokenForWaba } from "@/modules/whatsapp/services/embedded-signup"

const registerSchema = z.object({
  phone_number_id: z.string().min(1).max(64),
  pin: z.string().max(8).optional(),
})

/**
 * POST /api/app/whatsapp/phone-numbers/register
 * Register a Cloud API phone number so it leaves PENDING and becomes CONNECTED.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { phone_number_id, pin } = await parseBody(req, registerSchema)

  const phone = await prisma.whatsappPhoneNumber.findFirst({
    where: { phone_number_id, waba: { workspace_id: workspaceId } },
    include: { waba: true },
  })
  if (!phone) throw notFound("Phone number not found in this workspace.")

  const token = await metaAccessTokenForWaba(phone.waba)
  if (!token) return fail("No access token available.", 422)

  const result = await CloudApi.registerPhoneNumber(phone_number_id, token, pin || "123456")

  if (!result.success) {
    const err = (result.response as { error?: { error_user_msg?: string; message?: string } }).error
    const msg =
      err?.error_user_msg ?? err?.message ?? `Meta rejected the registration (HTTP ${result.status}).`
    return fail(msg, 422)
  }

  return ok({ success: true, message: "Phone number registered with the Cloud API." })
})
