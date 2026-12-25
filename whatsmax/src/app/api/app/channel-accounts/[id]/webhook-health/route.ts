import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { health } from "@/modules/inbox/services/meta-subscription"
import { telegramHealth } from "@/modules/telegram/services/telegram-connect"
import { wechatHealth } from "@/modules/wechat/services/wechat-connect"
import { requireSocialAccount, type Ctx } from "../shared"

/**
 * GET /api/app/channel-accounts/[id]/webhook-health
 * Mirrors InboxSetupController@webhookHealth — read-only diagnosis of the
 * inbound path for this account. Every channel answers in the same
 * `{ ok, checks }` shape so the connected-account row renders them identically;
 * only the checks themselves differ (Meta: app + page subscriptions; Telegram:
 * bot token + registered webhook; WeChat: credentials + console verification).
 */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const account = await requireSocialAccount(ctx, workspaceId)
  if (account.channel === "telegram") return ok(await telegramHealth(account))
  if (account.channel === "wechat") return ok(await wechatHealth(account))
  return ok(await health(account))
})
