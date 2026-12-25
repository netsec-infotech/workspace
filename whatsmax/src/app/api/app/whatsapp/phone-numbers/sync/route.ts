import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { resolveSystemMetaCredentials } from "@/modules/whatsapp/services/webhook-security"
import { syncPhoneNumbers, metaAccessTokenForWaba } from "@/modules/whatsapp/services/embedded-signup"

const syncSchema = z.object({ waba_id: z.string().max(64).optional().nullable() })

/**
 * POST /api/app/whatsapp/phone-numbers/sync
 * Port of WhatsappSetupController::syncPhoneNumbers — pull phone numbers for the
 * workspace's WABA from Meta and upsert them (+ their ChannelAccounts).
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { waba_id } = await parseBody(req, syncSchema)

  const waba = await prisma.whatsappBusinessAccount.findFirst({
    where: { workspace_id: workspaceId, ...(waba_id ? { waba_id } : {}) },
    orderBy: { id: "asc" },
  })
  if (!waba) throw notFound("No WhatsApp Business Account connected.")

  const meta = await resolveSystemMetaCredentials()
  const token = await metaAccessTokenForWaba(waba)
  if (!token) {
    return fail("No system user access token available for this workspace.", 422)
  }

  let count = 0
  try {
    count = await syncPhoneNumbers(
      waba,
      token,
      meta ?? { appId: null, appSecret: null, systemUserToken: token, configIdWhatsapp: null }
    )
  } catch (e) {
    console.warn("[wa-phone-sync] failed", { workspaceId, wabaId: waba.waba_id, error: (e as Error).message })
    return fail(
      "Could not load phone numbers from Meta. Check the WABA ID, that numbers are assigned in Business Manager, and that your system user token includes whatsapp_business_management.",
      422
    )
  }

  if (count === 0) {
    return fail(
      "Meta returned no phone numbers for this WABA. Confirm the number is added to this exact account in Meta Business Suite, then try again.",
      422
    )
  }

  return ok({ success: true, synced: count, message: `Synced ${count} phone number(s) from Meta.` })
})
