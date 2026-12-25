import type { ChannelAccount } from "@prisma/client"
import { prisma } from "@/lib/db"
import { forbidden, notFound, numericParam } from "@/lib/api"

export type Ctx = { params: Promise<{ id: string }> }

/**
 * Channels whose accounts are managed from these routes: connected one at a time
 * and disconnected one at a time. WhatsApp numbers are excluded because they are
 * managed through their WABA (DELETE /api/app/whatsapp/waba/[id]), and SMS /
 * email live on their own settings pages.
 */
const MANAGED_CHANNELS = new Set<ChannelAccount["channel"]>([
  "instagram",
  "messenger",
  "telegram",
  "wechat",
])

/**
 * Load a workspace-owned Instagram / Messenger / Telegram / WeChat channel
 * account.
 * Mirrors the InboxSetupController guards: other tenants' rows are invisible
 * (404) and channels managed elsewhere are refused (403).
 */
export async function requireSocialAccount(ctx: Ctx, workspaceId: number) {
  const id = numericParam((await ctx.params).id, "Channel account")
  const account = await prisma.channelAccount.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!account) throw notFound("Channel account not found.")
  if (!MANAGED_CHANNELS.has(account.channel)) throw forbidden()
  return account
}
