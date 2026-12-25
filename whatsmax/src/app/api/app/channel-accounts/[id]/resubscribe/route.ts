import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { resubscribe } from "@/modules/inbox/services/meta-subscription"
import { resubscribeTelegram } from "@/modules/telegram/services/telegram-connect"
import { resubscribeWechat } from "@/modules/wechat/services/wechat-connect"
import { requireSocialAccount, type Ctx } from "../shared"

/**
 * POST /api/app/channel-accounts/[id]/resubscribe
 * Mirrors InboxSetupController@resubscribeWebhooks — re-run the inbound wiring
 * for an already-connected account. Meta re-runs the app + page subscriptions;
 * Telegram re-registers `setWebhook` with a fresh routing token and secret;
 * WeChat, whose callback URL only lives in the Official Account console, re-issues
 * the access token instead (see resubscribeWechat).
 */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const account = await requireSocialAccount(ctx, workspaceId)
  if (account.channel === "telegram") return ok(await resubscribeTelegram(account))
  if (account.channel === "wechat") return ok(await resubscribeWechat(account))
  return ok(await resubscribe(account))
})
