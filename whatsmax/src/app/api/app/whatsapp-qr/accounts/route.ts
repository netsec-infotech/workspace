import { z } from "zod"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo, demoPhone } from "@/lib/demo"
import { enforceCountLimit } from "@/lib/usage"
import { prisma } from "@/lib/db"
import { WHATSAPP_QR_CHANNEL } from "@/modules/whatsapp-qr/constants"
import { createQrAccount, listQrAccounts } from "@/modules/whatsapp-qr/services/session-service"

/**
 * QR-linked WhatsApp accounts.
 *
 * Separate from /api/app/channel-accounts because linking a number is nothing
 * like registering a Cloud API credential: it needs a risk acknowledgement, it
 * creates a session row, and the account only becomes usable once a socket
 * actually opens.
 */

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const accounts = await listQrAccounts(workspaceId)

  return ok(
    accounts.map((account) => ({
      ...account,
      session: account.session
        ? { ...account.session, phone_e164: demoPhone(account.session.phone_e164) || null }
        : null,
    }))
  )
})

const createSchema = z.object({
  display_name: z.string().min(1).max(128),
  /**
   * Risk acknowledgement. Required, and stored with the user id and timestamp:
   * this transport is unofficial and the number can be banned, so "who agreed
   * to that, and when" has to be answerable later.
   */
  consented: z.literal(true, {
    message: "You must acknowledge the risks before linking a WhatsApp number.",
  }),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, createSchema)

  const [qrCount, totalCount] = await Promise.all([
    prisma.channelAccount.count({
      where: { workspace_id: workspaceId, channel: WHATSAPP_QR_CHANNEL },
    }),
    prisma.channelAccount.count({
      where: { workspace_id: workspaceId, channel: { in: ["whatsapp", WHATSAPP_QR_CHANNEL] } },
    }),
  ])

  // Both limits apply: a plan that allows N WhatsApp numbers should not allow
  // 2N by mixing transports.
  await enforceCountLimit(workspaceId, "whatsapp_qr_accounts", qrCount)
  await enforceCountLimit(workspaceId, "whatsapp_accounts", totalCount)

  const { accountId } = await createQrAccount(workspaceId, user.id, {
    displayName: data.display_name,
    consented: data.consented,
  })

  return created({ id: accountId })
})
