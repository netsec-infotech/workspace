import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { metaAccessTokenForWaba } from "@/modules/whatsapp/services/embedded-signup"

const displayNameSchema = z.object({
  phone_number_id: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
})

/**
 * POST /api/app/whatsapp/phone-numbers/display-name
 * Port of WhatsappSetupController::changeDisplayName — request a verified display
 * name change with Meta and mark the local row PENDING_REVIEW.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { phone_number_id, name } = await parseBody(req, displayNameSchema)

  const phone = await prisma.whatsappPhoneNumber.findFirst({
    where: { phone_number_id, waba: { workspace_id: workspaceId } },
    include: { waba: true },
  })
  if (!phone) throw notFound("Phone number not found in this workspace.")

  const token = await metaAccessTokenForWaba(phone.waba)
  if (!token) return fail("No access token available.", 422)

  const result = await CloudApi.requestDisplayNameChangeDirect(phone_number_id, name, token)

  if (!result.success) {
    const err = (result.response as { error?: { error_user_msg?: string; message?: string; code?: number } }).error
    const msg =
      err?.error_user_msg ??
      err?.message ??
      `Meta rejected the name change. Code: ${err?.code ?? "unknown"}`
    console.warn("[wa-display-name] change failed", {
      phone_number_id,
      newName: name,
      status: result.status,
      response: result.response,
    })
    return fail(msg, 422)
  }

  await prisma.whatsappPhoneNumber.update({
    where: { id: phone.id },
    data: { name_status: "PENDING_REVIEW", requested_verified_name: name },
  })

  return ok({
    success: true,
    message:
      "Display name change submitted. Meta will review it — this usually takes a few minutes to 24 hours.",
  })
})
