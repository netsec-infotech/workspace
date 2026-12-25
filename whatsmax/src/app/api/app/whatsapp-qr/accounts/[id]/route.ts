import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { getQrAccount } from "@/modules/whatsapp-qr/services/session-service"
import { callGateway, GatewayTimeoutError } from "@/modules/whatsapp-qr/services/bridge"

type Ctx = { params: Promise<{ id: string }> }

const patchSchema = z.object({
  display_name: z.string().min(1).max(128).optional(),
  /**
   * start  — open a socket (same as the connect route)
   * stop   — close the socket, keep the link so it can resume
   * restart— stop then start, for a wedged connection
   * logout — UNLINK the device from the user's phone; needs a new QR after
   */
  action: z.enum(["start", "stop", "restart", "logout"]).optional(),
})

export const PATCH = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const accountId = numericParam(id, "WhatsApp QR account")
  const data = await parseBody(req, patchSchema)

  // Scope check before anything else — never act on another workspace's socket.
  await getQrAccount(workspaceId, accountId)

  if (data.display_name) {
    await prisma.channelAccount.update({
      where: { id: accountId },
      data: { display_name: data.display_name.trim().slice(0, 128) },
    })
  }

  if (data.action) {
    try {
      await callGateway(
        { name: "control", data: { channelAccountId: accountId, action: data.action } },
        20_000
      )
    } catch (err) {
      // A stop/logout that the gateway never answered is not worth failing the
      // request over: the DB state below is what the UI reads, and a gateway
      // that comes back will not resume a session the operator ended.
      if (!(err instanceof GatewayTimeoutError)) throw err
      if (data.action === "logout" || data.action === "stop") {
        await prisma.whatsappQrSession.update({
          where: { channel_account_id: accountId },
          data: {
            status: data.action === "logout" ? "logged_out" : "closed",
            qr: null,
            pairing_code: null,
            disconnect_reason: `manual_${data.action}`,
            ...(data.action === "logout" ? { creds_enc: null } : {}),
          },
        })
        await prisma.channelAccount.update({
          where: { id: accountId },
          data: { status: data.action === "logout" ? "error" : "inactive" },
        })
      } else {
        throw err
      }
    }
  }

  return ok({ id: accountId })
})

/**
 * Delete the account entirely. Attempts a clean unlink first so the device does
 * not linger in the customer's WhatsApp → Linked Devices list, but never lets a
 * dead gateway block the delete.
 */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const accountId = numericParam(id, "WhatsApp QR account")

  await getQrAccount(workspaceId, accountId)

  try {
    await callGateway(
      { name: "control", data: { channelAccountId: accountId, action: "logout" } },
      10_000
    )
  } catch {
    // Gateway down or already stopped — proceed with the local delete.
  }

  // Auth keys cascade from the session row; conversations keep their history
  // with a null channel_account_id rather than being destroyed.
  await prisma.whatsappQrSession.deleteMany({ where: { channel_account_id: accountId } })
  await prisma.conversation.updateMany({
    where: { channel_account_id: accountId },
    data: { channel_account_id: null },
  })
  await prisma.channelAccount.delete({ where: { id: accountId } })

  return noContent()
})
