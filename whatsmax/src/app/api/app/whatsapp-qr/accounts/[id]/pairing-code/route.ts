import { z } from "zod"
import { handler, parseBody, ok, numericParam, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { getQrAccount } from "@/modules/whatsapp-qr/services/session-service"
import { callGateway, GatewayTimeoutError } from "@/modules/whatsapp-qr/services/bridge"
import { pairingDigits } from "@/modules/whatsapp-qr/services/jid"

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({
  /** Full number including country code; separators are stripped server-side. */
  phone: z.string().min(7).max(24),
})

/**
 * Pairing-code linking — the alternative to scanning a QR, for people setting
 * this up from the phone that holds the WhatsApp account (where there is no
 * second screen to scan from).
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const accountId = numericParam(id, "WhatsApp QR account")
  const { phone } = await parseBody(req, schema)

  const digits = pairingDigits(phone)
  if (digits.length < 7) {
    throw new HttpError(422, "Enter the full phone number, including the country code.")
  }

  const { session } = await getQrAccount(workspaceId, accountId)
  if (!session?.consented_at) {
    throw new HttpError(422, "You must acknowledge the risks before linking a WhatsApp number.")
  }

  try {
    const result = await callGateway<{ code: string }>(
      { name: "pairing-code", data: { channelAccountId: accountId, phone: digits } },
      20_000
    )
    return ok(result)
  } catch (err) {
    if (err instanceof GatewayTimeoutError) {
      throw new HttpError(
        503,
        "The WhatsApp gateway is not responding. Make sure the gateway process is running."
      )
    }
    throw err
  }
})
