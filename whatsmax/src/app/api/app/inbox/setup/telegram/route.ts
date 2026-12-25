import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { connectTelegram } from "@/modules/telegram/services/telegram-connect"

/**
 * POST /api/app/inbox/setup/telegram
 *
 * Connect a Telegram bot with a token from @BotFather. Telegram has no OAuth and
 * no shared platform app, so this is the only connect path — the equivalent of
 * the "manual setup" tab on Instagram / Messenger, with nothing to embed.
 */
const schema = z.object({
  bot_token: z
    .string()
    .trim()
    .min(1, "Bot token is required.")
    // Generous upper bound: @BotFather tokens are ~46 chars, but the shape check
    // in connectTelegram is what actually validates the format.
    .max(256, "That token is too long to be a Telegram bot token."),
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, schema)
  return ok(await connectTelegram(workspaceId, data.bot_token))
})
