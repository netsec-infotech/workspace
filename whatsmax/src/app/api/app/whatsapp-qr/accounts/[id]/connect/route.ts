import { handler, ok, numericParam, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { getQrAccount } from "@/modules/whatsapp-qr/services/session-service"
import {
  callGateway,
  GatewayTimeoutError,
} from "@/modules/whatsapp-qr/services/bridge"

type Ctx = { params: Promise<{ id: string }> }

/**
 * Ask the gateway to open a socket for this account. The QR itself arrives
 * asynchronously — over Pusher, and on the `state` route as a fallback — because
 * WhatsApp issues it a moment after the connection starts.
 */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const accountId = numericParam(id, "WhatsApp QR account")

  const { session } = await getQrAccount(workspaceId, accountId)
  if (!session) throw new HttpError(422, "This account has no session record.")
  if (!session.consented_at) {
    throw new HttpError(422, "You must acknowledge the risks before linking a WhatsApp number.")
  }
  if (session.status === "banned") {
    throw new HttpError(
      422,
      "WhatsApp has blocked this number. Linking it again will not restore access."
    )
  }

  try {
    const result = await callGateway<{ status: string }>(
      { name: "control", data: { channelAccountId: accountId, action: "start" } },
      // Starting a socket is quick; the QR arrives separately.
      15_000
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
