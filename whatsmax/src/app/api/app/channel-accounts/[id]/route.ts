import { prisma } from "@/lib/db"
import { handler, noContent } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { disconnectTelegram } from "@/modules/telegram/services/telegram-connect"
import { disconnectWechat } from "@/modules/wechat/services/wechat-connect"
import { requireSocialAccount, type Ctx } from "./shared"

/**
 * DELETE — disconnect an Instagram / Messenger / Telegram / WeChat account. Mirrors
 * InboxSetupController@destroy, which 403s for any other channel: WhatsApp
 * numbers are removed with their WABA (DELETE /api/app/whatsapp/waba/[id]).
 *
 * Telegram also gets a `deleteWebhook` first, so the bot stops pointing at an
 * endpoint that is about to stop resolving. It is best-effort: a bot whose token
 * was already revoked must still be removable. WeChat has nothing to unregister
 * (its server URL lives in the console), so it only drops its cached access token.
 */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const account = await requireSocialAccount(ctx, workspaceId)
  if (account.channel === "telegram") await disconnectTelegram(account)
  if (account.channel === "wechat") await disconnectWechat(account)
  await prisma.channelAccount.delete({ where: { id: account.id } })
  return noContent()
})
