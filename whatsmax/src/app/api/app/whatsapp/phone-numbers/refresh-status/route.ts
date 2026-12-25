import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { metaAccessTokenForWaba } from "@/modules/whatsapp/services/embedded-signup"

const refreshSchema = z.object({ phone_number_id: z.string().min(1).max(64) })

/**
 * POST /api/app/whatsapp/phone-numbers/refresh-status
 * Port of WhatsappSetupController::refreshPhoneStatus — re-fetch a phone number's
 * verification/quality details from Meta and patch the local row.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { phone_number_id } = await parseBody(req, refreshSchema)

  const phone = await prisma.whatsappPhoneNumber.findFirst({
    where: { phone_number_id, waba: { workspace_id: workspaceId } },
    include: { waba: true },
  })
  if (!phone) throw notFound("Phone number not found in this workspace.")

  const token = await metaAccessTokenForWaba(phone.waba)
  if (!token) return fail("No access token available.", 422)

  const details = await CloudApi.fetchPhoneNumberDetails(phone_number_id, token)
  if (!details) return fail("Could not fetch phone number details from Meta.", 422)

  const throughput =
    details.throughput && typeof details.throughput === "object"
      ? (details.throughput as Record<string, unknown>)
      : {}
  const tier = details.messaging_limit_tier ?? throughput.level

  const patch: Record<string, string> = {}
  const set = (key: string, v: unknown) => {
    if (typeof v === "string" && v !== "") patch[key] = v
  }
  set("display_phone", details.display_phone_number)
  set("verified_name", details.verified_name)
  set("quality_rating", details.quality_rating)
  set("messaging_limit_tier", typeof tier === "string" ? tier : undefined)
  set("code_verification_status", details.code_verification_status)
  set("name_status", details.name_status)
  set("requested_verified_name", details.requested_verified_name)
  set("account_mode", details.account_mode)

  if (Object.keys(patch).length > 0) {
    await prisma.whatsappPhoneNumber.update({ where: { id: phone.id }, data: patch })
  }

  return ok({ success: true, data: { ...details, phone_number_id } })
})
