import type { ChannelAccount, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { decryptJson, encryptJson, randomToken, sha256 } from "@/lib/crypto"
import { env } from "@/lib/env"
import { HttpError } from "@/lib/api"
import type { HealthCheck, ResubscribeStep } from "@/modules/inbox/services/meta-subscription"
import { queueWorkerCheck } from "@/modules/inbox/services/meta-subscription"
import {
  TelegramApiError,
  TelegramBot,
  botIdFromToken,
  looksLikeBotToken,
} from "./bot-api"

/**
 * Telegram connect / disconnect / diagnostics — the counterpart of
 * `meta-connect.ts` + the `health` / `resubscribe` half of `meta-subscription.ts`,
 * for a channel with no OAuth and no app review.
 *
 * Connecting is: paste a @BotFather token → `getMe` proves it works and names
 * the bot → `setWebhook` points Telegram at this install. There is no shared
 * platform app, so unlike Meta every account carries its own credential and its
 * own callback URL.
 *
 * Persisted shape (what telegram-inbound and the send driver expect):
 *   credentials { bot_token, webhook_secret }
 *   meta_json   { bot_id, bot_username, webhook_token_hash, webhook_url,
 *                 connected_at, ai_chatbot_id? }
 *   business_account_id = bot_id   ← the provider-side account identifier,
 *                                     same role as the Meta page id
 *
 * The callback URL is `/api/webhooks/telegram/{token}`. Two secrets, two jobs:
 *  - the URL token routes the delivery to one ChannelAccount. Only its SHA-256
 *    is stored, so a database leak does not reveal live callback URLs.
 *  - `webhook_secret` is handed to Telegram as `secret_token` and comes back in
 *    the `X-Telegram-Bot-Api-Secret-Token` header, which is what proves the
 *    request is Telegram's and not someone who guessed the URL.
 */

export interface TelegramCredentials {
  bot_token: string
  webhook_secret: string
}

export interface TelegramConnectResult {
  success: true
  connected: number
  name: string
  bot_username: string | null
  webhook_url: string
  warnings: string[]
}

function appBaseUrl(): string {
  return env.appUrl.replace(/\/+$/, "")
}

/** Per-account callback URL. The token is the routing key, never the bot token. */
export function telegramWebhookUrl(token: string): string {
  return `${appBaseUrl()}/api/webhooks/telegram/${token}`
}

export function telegramCreds(account: ChannelAccount): Partial<TelegramCredentials> {
  return decryptJson<TelegramCredentials>(account.credentials) ?? {}
}

export function telegramMeta(account: ChannelAccount): Record<string, unknown> {
  return account.meta_json && typeof account.meta_json === "object"
    ? (account.meta_json as Record<string, unknown>)
    : {}
}

/** A bot client for a connected account, or null when the token is missing. */
export function botFor(account: ChannelAccount): TelegramBot | null {
  const token = telegramCreds(account).bot_token
  return token ? new TelegramBot(token) : null
}

/**
 * Resolve the ChannelAccount a webhook delivery belongs to from the URL token.
 * Matched on the stored SHA-256 — the plaintext token exists only in the URL we
 * gave Telegram.
 */
export async function resolveAccountByWebhookToken(
  token: string
): Promise<ChannelAccount | null> {
  if (!token) return null
  return prisma.channelAccount.findFirst({
    where: {
      channel: "telegram",
      meta_json: { path: "$.webhook_token_hash", equals: sha256(token) },
    },
  })
}

/** Turn a Bot API failure into a message a workspace admin can act on. */
function connectErrorMessage(err: unknown): string {
  if (err instanceof TelegramApiError) {
    if (err.code === 401) {
      return "Telegram rejected that bot token. Copy it again from @BotFather — a revoked or regenerated token stops working immediately."
    }
    if (err.code === 429) {
      return `Telegram is rate-limiting this bot. Try again in ${err.retryAfter ?? 30} seconds.`
    }
    return `Telegram rejected the request: ${err.message}`
  }
  return `Could not reach Telegram: ${(err as Error).message}`
}

/**
 * Connect (or re-connect) a Telegram bot to this workspace.
 *
 * Re-running it for a bot that is already connected rotates the callback token
 * and secret rather than creating a second account, so a workspace that pasted
 * a regenerated token recovers instead of ending up with two half-working rows
 * pointing at the same bot.
 */
export async function connectTelegram(
  workspaceId: number,
  rawToken: string
): Promise<TelegramConnectResult> {
  const botToken = rawToken.trim()
  if (!looksLikeBotToken(botToken)) {
    throw new HttpError(
      422,
      "That does not look like a bot token. @BotFather issues tokens in the form 123456789:AA... — paste the whole line."
    )
  }

  const botId = botIdFromToken(botToken)
  if (!botId) throw new HttpError(422, "Could not read the bot id from that token.")

  const bot = new TelegramBot(botToken)

  // 1. Prove the token works and learn the bot's name before persisting anything.
  let me: Awaited<ReturnType<TelegramBot["getMe"]>>
  try {
    me = await bot.getMe()
  } catch (err) {
    throw new HttpError(422, connectErrorMessage(err))
  }

  // 2. Refuse a bot another workspace already owns: both installs would fight
  //    over setWebhook (Telegram allows exactly one), and whoever connected
  //    last would silently steal the other's messages.
  const foreign = await prisma.channelAccount.findFirst({
    where: { channel: "telegram", business_account_id: botId, workspace_id: { not: workspaceId } },
    select: { id: true },
  })
  if (foreign) {
    throw new HttpError(
      422,
      "This bot is already connected to another workspace. A Telegram bot can only deliver to one destination — create a separate bot with @BotFather."
    )
  }

  // 3. Fresh routing token + delivery secret on every connect.
  const webhookToken = randomToken(24)
  const webhookSecret = randomToken(32)
  const webhookUrl = telegramWebhookUrl(webhookToken)

  const warnings: string[] = []
  let status: "active" | "error" = "active"
  try {
    await bot.setWebhook(webhookUrl, webhookSecret)
  } catch (err) {
    // Persist anyway with status=error: the credential is valid and the admin
    // can retry from the account row, which beats losing the token entirely.
    status = "error"
    warnings.push(
      `Inbound messages will NOT arrive until the webhook is registered: ${connectErrorMessage(err)}`
    )
  }

  if (!appBaseUrl().startsWith("https://")) {
    warnings.push(
      "Telegram only delivers webhooks to HTTPS URLs. APP_URL is not HTTPS, so inbound messages will not arrive on this install."
    )
  }

  const displayName = me.username ? `@${me.username}` : me.first_name || `Bot ${botId}`
  const meta: Record<string, unknown> = {
    bot_id: botId,
    bot_username: me.username ?? null,
    bot_name: me.first_name ?? null,
    webhook_token_hash: sha256(webhookToken),
    webhook_url: webhookUrl,
    connected_at: new Date().toISOString(),
  }

  const existing = await prisma.channelAccount.findFirst({
    where: { workspace_id: workspaceId, channel: "telegram", business_account_id: botId },
  })

  // Keep the chatbot assignment across a re-connect — it lives in meta_json and
  // would otherwise be silently dropped by the overwrite.
  if (existing) {
    const prior = telegramMeta(existing).ai_chatbot_id
    if (prior != null) meta.ai_chatbot_id = prior
  }

  const data = {
    channel: "telegram" as const,
    provider: "telegram",
    display_name: displayName.slice(0, 128),
    business_account_id: botId,
    credentials: encryptJson({ bot_token: botToken, webhook_secret: webhookSecret }),
    status,
    meta_json: meta as Prisma.InputJsonObject,
  }

  const account = existing
    ? await prisma.channelAccount.update({ where: { id: existing.id }, data })
    : await prisma.channelAccount.create({ data: { workspace_id: workspaceId, ...data } })

  return {
    success: true,
    connected: account.id,
    name: displayName,
    bot_username: me.username ?? null,
    webhook_url: webhookUrl,
    warnings,
  }
}

/**
 * Best-effort `deleteWebhook` before the account row goes away, so the bot
 * stops pointing at an endpoint that will now 404. Never throws: a bot whose
 * token was already revoked must still be removable.
 */
export async function disconnectTelegram(account: ChannelAccount): Promise<void> {
  const bot = botFor(account)
  if (!bot) return
  try {
    await bot.deleteWebhook(true)
  } catch (err) {
    console.warn("[telegram] deleteWebhook on disconnect failed:", (err as Error).message)
  }
}

/**
 * Re-register the webhook for an already-connected bot — the Telegram analogue
 * of the Meta "Re-subscribe" action. The routing token and secret are rotated,
 * because the usual reason to press this is that the old ones are suspect.
 */
export async function resubscribeTelegram(
  account: ChannelAccount
): Promise<{ ok: boolean; steps: ResubscribeStep[] }> {
  const creds = telegramCreds(account)
  const steps: ResubscribeStep[] = []

  if (!creds.bot_token) {
    steps.push({
      key: "bot_token",
      ok: false,
      detail: "No bot token is stored for this account — reconnect it with a token from @BotFather.",
    })
    return { ok: false, steps }
  }

  const bot = new TelegramBot(creds.bot_token)
  const webhookToken = randomToken(24)
  const webhookSecret = randomToken(32)
  const webhookUrl = telegramWebhookUrl(webhookToken)

  try {
    // drop_pending_updates=false: a re-subscribe is a repair, and the backlog
    // that piled up while the webhook was broken is exactly what we want back.
    await bot.setWebhook(webhookUrl, webhookSecret, false)
  } catch (err) {
    steps.push({ key: "webhook", ok: false, detail: connectErrorMessage(err) })
    return { ok: false, steps }
  }

  await prisma.channelAccount.update({
    where: { id: account.id },
    data: {
      status: "active",
      credentials: encryptJson({ bot_token: creds.bot_token, webhook_secret: webhookSecret }),
      meta_json: {
        ...telegramMeta(account),
        webhook_token_hash: sha256(webhookToken),
        webhook_url: webhookUrl,
      } as Prisma.InputJsonObject,
    },
  })

  steps.push({ key: "webhook", ok: true, detail: "Telegram webhook re-registered for this bot." })
  return { ok: true, steps }
}

/**
 * Read-only diagnosis, in the same `{ ok, checks }` shape the Meta health check
 * returns so the connected-account row renders both identically.
 */
export async function telegramHealth(
  account: ChannelAccount
): Promise<{ ok: boolean; checks: HealthCheck[] }> {
  const creds = telegramCreds(account)
  const checks: HealthCheck[] = []

  // 1. The credential itself.
  if (!creds.bot_token) {
    checks.push({
      key: "bot_token",
      ok: false,
      severity: "error",
      detail: "No bot token is stored — reconnect this bot with a token from @BotFather.",
    })
    return { ok: false, checks }
  }

  const bot = new TelegramBot(creds.bot_token)
  let botOk = false
  try {
    const me = await bot.getMe()
    botOk = true
    checks.push({
      key: "bot_token",
      ok: true,
      severity: "error",
      detail: `Token accepted by Telegram${me.username ? ` (@${me.username})` : ""}.`,
    })
  } catch (err) {
    checks.push({ key: "bot_token", ok: false, severity: "error", detail: connectErrorMessage(err) })
  }

  // 2. Where Telegram currently delivers, and whether it is us.
  if (botOk) {
    checks.push(await checkWebhook(bot, account))
  }

  // 3. Background pipeline — shared with the Meta check so the copy and the
  //    stuck-job thresholds cannot drift apart.
  checks.push(await queueWorkerCheck())

  // 4. Last inbound message (informational).
  const lastIn = await prisma.message.aggregate({
    where: {
      direction: "in",
      conversation: { channel_account_id: account.id, workspace_id: account.workspace_id },
    },
    _max: { created_at: true },
  })
  const lastAt = lastIn._max.created_at
  checks.push({
    key: "last_inbound",
    ok: true,
    severity: "info",
    detail: lastAt
      ? `Last inbound message received at ${lastAt.toISOString().replace("T", " ").slice(0, 19)} UTC.`
      : "No inbound message has ever been stored for this account.",
  })

  return { ok: checks.every((c) => c.ok || c.severity === "info"), checks }
}

async function checkWebhook(bot: TelegramBot, account: ChannelAccount): Promise<HealthCheck> {
  const key = "webhook"
  const expected = String(telegramMeta(account).webhook_url ?? "")

  let info: Awaited<ReturnType<TelegramBot["getWebhookInfo"]>>
  try {
    info = await bot.getWebhookInfo()
  } catch (err) {
    return { key, ok: false, severity: "error", detail: connectErrorMessage(err) }
  }

  if (!info.url) {
    return {
      key,
      ok: false,
      severity: "error",
      detail: "This bot has no webhook registered with Telegram — use Re-subscribe.",
    }
  }
  if (expected && info.url !== expected) {
    return {
      key,
      ok: false,
      severity: "error",
      detail:
        "Telegram is delivering this bot's messages to a different URL — another install or tool has taken it over. Use Re-subscribe to claim it back.",
    }
  }

  // A delivery error Telegram is still retrying is the single most useful signal
  // here, so it outranks the pending count.
  if (info.last_error_message) {
    const at = info.last_error_date
      ? new Date(info.last_error_date * 1000).toISOString().replace("T", " ").slice(0, 19)
      : "recently"
    return {
      key,
      ok: false,
      severity: "warning",
      detail: `Telegram's last delivery attempt failed at ${at} UTC: ${info.last_error_message}`,
    }
  }
  if ((info.pending_update_count ?? 0) > 0) {
    return {
      key,
      ok: false,
      severity: "warning",
      detail: `${info.pending_update_count} update(s) are queued at Telegram and have not been delivered yet.`,
    }
  }
  return { key, ok: true, severity: "error", detail: "Telegram is delivering to this install." }
}
