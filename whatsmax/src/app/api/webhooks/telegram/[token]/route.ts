import { timingSafeEqual } from "@/lib/crypto"
import { webhookRateLimited } from "@/lib/rate-limit"
import type { TelegramUpdate } from "@/modules/telegram/services/bot-api"
import {
  resolveAccountByWebhookToken,
  telegramCreds,
} from "@/modules/telegram/services/telegram-connect"
import { intakeTelegramWebhook } from "@/modules/telegram/services/telegram-inbound"

/**
 * Telegram Bot API webhook endpoint — the Telegram counterpart of
 * /api/webhooks/meta/[token].
 *
 * Telegram never sends a verification GET: `setWebhook` succeeds or fails at
 * registration time, so this route is POST-only.
 *
 * Authentication is two-layered, and both layers are per-account rather than
 * per-install (there is no shared platform app on this channel):
 *   1. the URL `token` selects the ChannelAccount — matched against the stored
 *      SHA-256, so the database never holds a working callback URL;
 *   2. `X-Telegram-Bot-Api-Secret-Token` must equal the `secret_token` we handed
 *      to `setWebhook`, which is what proves the caller is Telegram.
 *
 * A verified update is queued on `QUEUES.inbound`
 * (`intakeTelegramWebhook` → workers/handlers/inbox-inbound.ts →
 * `processTelegramUpdate`) and acked at once.
 */

type Ctx = { params: Promise<{ token: string }> }

/** Telegram retries any non-2xx, so only a genuinely lost update answers 5xx. */
const ACK = Response.json({ ok: true })

export async function POST(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited

  const { token } = await ctx.params
  const account = await resolveAccountByWebhookToken(token)
  if (!account) {
    console.warn("[telegram-webhook] no channel account for callback token")
    return new Response("Forbidden", { status: 403 })
  }

  const expected = telegramCreds(account).webhook_secret ?? ""
  const provided = req.headers.get("x-telegram-bot-api-secret-token") ?? ""
  if (!expected || !timingSafeEqual(expected, provided)) {
    console.warn("[telegram-webhook] secret token mismatch", { channel_account_id: account.id })
    return new Response("Invalid secret token", { status: 401 })
  }

  let update: TelegramUpdate
  try {
    update = (await req.json()) as TelegramUpdate
  } catch {
    // Malformed body: acking stops Telegram retrying something we can never parse.
    return ACK
  }
  if (!update || typeof update.update_id !== "number") return ACK

  // Queue it and ack. Only when both the queue AND the inline fallback fail do
  // we answer 5xx — the processor released its dedup row, so Telegram's
  // redelivery is processed instead of being discarded as a duplicate.
  const result = await intakeTelegramWebhook(account.id, update)
  if (result === "failed") {
    return Response.json({ ok: false }, { status: 500 })
  }

  return ACK
}
