import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import {
  metaAccessTokenForWaba,
  subscribeWabaWebhooks,
} from "@/modules/whatsapp/services/embedded-signup"
import { resolveSystemMetaCredentials } from "@/modules/whatsapp/services/webhook-security"

/**
 * POST /api/app/whatsapp/reregister-webhook — re-subscribe a WABA to the Meta
 * App's webhook and re-register the global callback URL. Port of
 * WhatsappEmbeddedSignupController@reregisterWebhook.
 *
 * Needed when the callback URL changes (a new domain) or Meta silently drops the
 * subscription — without it the only fix is to redo the whole embedded signup.
 */

const schema = z.object({ waba_id: z.coerce.number().int().positive() })

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { waba_id } = await parseBody(req, schema)

  const waba = await prisma.whatsappBusinessAccount.findFirst({
    where: { id: waba_id, workspace_id: workspaceId },
  })
  if (!waba) throw notFound("WhatsApp Business Account not found.")

  const meta = await resolveSystemMetaCredentials()
  if (!meta?.appId || !meta.appSecret) {
    return fail("Meta App credentials not configured.", 422)
  }

  const token = await metaAccessTokenForWaba(waba)
  if (!token) return fail("No access token available for this WABA.", 422)

  const error = await subscribeWabaWebhooks(waba.waba_id, token, meta)
  if (error) return fail(error, 422)

  return ok({ success: true, message: "Webhook re-registered with Meta." })
})
