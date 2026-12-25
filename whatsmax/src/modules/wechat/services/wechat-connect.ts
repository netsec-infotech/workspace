import type { ChannelAccount, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { decryptJson, encryptJson, randomToken, sha256 } from "@/lib/crypto"
import { env } from "@/lib/env"
import { HttpError } from "@/lib/api"
import type { HealthCheck, ResubscribeStep } from "@/modules/inbox/services/meta-subscription"
import { queueWorkerCheck } from "@/modules/inbox/services/meta-subscription"
import { WechatOa, describeError } from "./wechat-api"

/**
 * WeChat Official Account connect / disconnect / diagnostics — the counterpart
 * of `meta-connect.ts` and `telegram-connect.ts` for a channel where the
 * callback is configured by hand.
 *
 * WeChat has no `setWebhook` and no OAuth: the workspace pastes the AppID and
 * AppSecret here, and we hand back a callback URL and a Token they paste into
 * the Official Account console (设置与开发 → 基本配置 → 服务器配置). Connecting is
 * therefore two-sided, and `connectWechat` only owns the half it can verify —
 * that the credentials really fetch an access token.
 *
 * Persisted shape (what wechat-inbound and the send driver expect):
 *   credentials { app_id, app_secret, verify_token, encoding_aes_key? }
 *   meta_json   { webhook_token_hash, webhook_url, encrypt_mode, oa_id?,
 *                 connected_at, verified_at?, ai_chatbot_id? }
 *   business_account_id = app_id   ← the provider-side account identifier,
 *                                    same role as the Meta page id
 *
 * Three secrets, three jobs:
 *  - the URL token routes a delivery to one ChannelAccount. Only its SHA-256 is
 *    stored, so a database leak does not reveal live callback URLs.
 *  - `verify_token` is the console's Token field. WeChat signs every callback
 *    with it, which is what proves a request is WeChat's.
 *  - `encoding_aes_key` is only set when the account runs in safe mode (安全模式),
 *    where the message body arrives encrypted.
 */

export interface WechatCredentials {
  app_id: string
  app_secret: string
  verify_token: string
  encoding_aes_key?: string | null
}

export interface WechatConnectResult {
  success: true
  connected: number
  name: string
  app_id: string
  webhook_url: string
  verify_token: string
  encrypt_mode: "plain" | "safe"
  warnings: string[]
}

function appBaseUrl(): string {
  return env.appUrl.replace(/\/+$/, "")
}

/** Per-account callback URL. The token is the routing key, never a credential. */
export function wechatWebhookUrl(token: string): string {
  return `${appBaseUrl()}/api/webhooks/wechat/${token}`
}

export function wechatCreds(account: ChannelAccount): Partial<WechatCredentials> {
  return decryptJson<WechatCredentials>(account.credentials) ?? {}
}

export function wechatMeta(account: ChannelAccount): Record<string, unknown> {
  return account.meta_json && typeof account.meta_json === "object"
    ? (account.meta_json as Record<string, unknown>)
    : {}
}

/** An API client for a connected account, or null when credentials are missing. */
export function oaFor(account: ChannelAccount): WechatOa | null {
  const creds = wechatCreds(account)
  if (!creds.app_id || !creds.app_secret) return null
  return new WechatOa({
    appId: creds.app_id,
    appSecret: creds.app_secret,
    encodingAesKey: creds.encoding_aes_key ?? null,
  })
}

/**
 * Resolve the ChannelAccount a callback belongs to from the URL token. Matched
 * on the stored SHA-256 — the plaintext token exists only in the URL the
 * workspace pasted into the WeChat console.
 */
export async function resolveAccountByWebhookToken(
  token: string
): Promise<ChannelAccount | null> {
  if (!token) return null
  return prisma.channelAccount.findFirst({
    where: {
      channel: "wechat",
      meta_json: { path: "$.webhook_token_hash", equals: sha256(token) },
    },
  })
}

export interface ConnectWechatInput {
  appId: string
  appSecret: string
  /** 43-character EncodingAESKey — only for accounts running in safe mode. */
  encodingAesKey?: string | null
  /** Optional label; defaults to the AppID, which is all WeChat will tell us. */
  displayName?: string | null
}

/**
 * Connect (or re-connect) a WeChat Official Account to this workspace.
 *
 * Re-running it for an AppID that is already connected rotates the callback
 * token and console Token rather than creating a second account, so a workspace
 * that reset its AppSecret recovers instead of ending up with two half-working
 * rows for the same Official Account.
 *
 * Status starts as `inactive`: unlike Meta and Telegram we cannot register the
 * callback ourselves, so the account only becomes `active` when WeChat actually
 * verifies the URL (see `markVerified`, called from the webhook route).
 */
export async function connectWechat(
  workspaceId: number,
  input: ConnectWechatInput
): Promise<WechatConnectResult> {
  const appId = (input.appId ?? "").trim()
  const appSecret = (input.appSecret ?? "").trim()
  const aesKey = (input.encodingAesKey ?? "").trim()

  if (!appId || !appSecret) {
    throw new HttpError(422, "Both the AppID and the AppSecret are required.")
  }
  if (aesKey && aesKey.length !== 43) {
    throw new HttpError(
      422,
      "The EncodingAESKey must be exactly the 43 characters shown in the Official Account console. Leave it empty to run in plain mode."
    )
  }

  // 1. Prove the credentials work before persisting anything. This also surfaces
  //    an IP whitelist problem (errcode 40164) at connect time rather than on
  //    the first customer message.
  const oa = new WechatOa({ appId, appSecret, encodingAesKey: aesKey || null })
  try {
    await oa.accessToken(true)
  } catch (err) {
    throw new HttpError(422, describeError(err))
  }

  // 2. Refuse an Official Account another workspace already owns: WeChat allows
  //    exactly one server URL per account, so whoever configured it last would
  //    silently steal the other's messages.
  const foreign = await prisma.channelAccount.findFirst({
    where: { channel: "wechat", business_account_id: appId, workspace_id: { not: workspaceId } },
    select: { id: true },
  })
  if (foreign) {
    throw new HttpError(
      422,
      "This Official Account is already connected to another workspace. WeChat delivers to a single server URL per account."
    )
  }

  // 3. Fresh routing token + console Token on every connect. The console Token
  //    must be 3–32 alphanumeric characters, which a 16-hex-char token satisfies.
  const webhookToken = randomToken(24)
  const verifyToken = randomToken(8)
  const webhookUrl = wechatWebhookUrl(webhookToken)

  const warnings: string[] = [
    "Paste the callback URL and Token below into the Official Account console (Settings & Development → Basic configuration → Server configuration), then press Submit there. Messages only arrive once WeChat has verified the URL.",
  ]
  if (!appBaseUrl().startsWith("https://")) {
    warnings.push(
      "WeChat only accepts callback URLs on port 80 (http) or 443 (https). APP_URL points somewhere else, so URL verification will fail on this install."
    )
  }

  const existing = await prisma.channelAccount.findFirst({
    where: { workspace_id: workspaceId, channel: "wechat", business_account_id: appId },
  })

  const meta: Record<string, unknown> = {
    webhook_token_hash: sha256(webhookToken),
    webhook_url: webhookUrl,
    encrypt_mode: aesKey ? "safe" : "plain",
    connected_at: new Date().toISOString(),
  }

  // Keep the chatbot assignment and the "WeChat has verified us" marker across a
  // re-connect — both live in meta_json and would be dropped by the overwrite.
  if (existing) {
    const prior = wechatMeta(existing)
    if (prior.ai_chatbot_id != null) meta.ai_chatbot_id = prior.ai_chatbot_id
    if (prior.oa_id != null) meta.oa_id = prior.oa_id
  }

  const displayName = (input.displayName ?? "").trim() || `WeChat ${appId}`
  const data = {
    channel: "wechat" as const,
    provider: "wechat",
    display_name: displayName.slice(0, 128),
    business_account_id: appId,
    credentials: encryptJson({
      app_id: appId,
      app_secret: appSecret,
      verify_token: verifyToken,
      encoding_aes_key: aesKey || null,
    }),
    // Not active until WeChat verifies the callback URL the admin pastes.
    status: "inactive" as const,
    meta_json: meta as Prisma.InputJsonObject,
  }

  const account = existing
    ? await prisma.channelAccount.update({ where: { id: existing.id }, data })
    : await prisma.channelAccount.create({ data: { workspace_id: workspaceId, ...data } })

  return {
    success: true,
    connected: account.id,
    name: displayName,
    app_id: appId,
    webhook_url: webhookUrl,
    verify_token: verifyToken,
    encrypt_mode: aesKey ? "safe" : "plain",
    warnings,
  }
}

/**
 * Flip an account to `active` the first time WeChat verifies its callback URL.
 * Called from the webhook route's GET handler, which is the only proof we get
 * that the console-side half of the connection is done.
 */
export async function markVerified(account: ChannelAccount): Promise<void> {
  if (account.status === "active" && wechatMeta(account).verified_at) return
  await prisma.channelAccount.update({
    where: { id: account.id },
    data: {
      status: "active",
      meta_json: {
        ...wechatMeta(account),
        verified_at: new Date().toISOString(),
      } as Prisma.InputJsonObject,
    },
  })
}

/** Record the Official Account's own id (`gh_…`), learned from the first callback. */
export async function rememberOaId(account: ChannelAccount, oaId: string): Promise<void> {
  if (!oaId || wechatMeta(account).oa_id === oaId) return
  await prisma.channelAccount.update({
    where: { id: account.id },
    data: { meta_json: { ...wechatMeta(account), oa_id: oaId } as Prisma.InputJsonObject },
  })
}

/**
 * There is nothing to unregister on WeChat's side — the server URL lives in the
 * console. Dropping the cached access token is the one thing worth doing, so a
 * re-connect with a different AppSecret never reuses the old account's token.
 */
export async function disconnectWechat(account: ChannelAccount): Promise<void> {
  const oa = oaFor(account)
  if (!oa) return
  try {
    await oa.forgetToken()
  } catch (err) {
    console.warn("[wechat] clearing the cached access token failed:", (err as Error).message)
  }
}

/**
 * The WeChat analogue of the Meta "Re-subscribe" action. WeChat has no
 * subscription to re-register, so the repair that actually helps is discarding
 * the cached access token and fetching a fresh one — which is exactly what fixes
 * the common failures (the AppSecret was reset in the console, or another tool
 * sharing this AppID invalidated the token).
 *
 * The callback URL and Token are deliberately NOT rotated: they only live in the
 * WeChat console, so rotating them would break a working account until someone
 * pasted the new pair by hand.
 */
export async function resubscribeWechat(
  account: ChannelAccount
): Promise<{ ok: boolean; steps: ResubscribeStep[] }> {
  const steps: ResubscribeStep[] = []
  const oa = oaFor(account)

  if (!oa) {
    steps.push({
      key: "credentials",
      ok: false,
      detail:
        "No AppID / AppSecret is stored for this account — reconnect it from the Official Account console.",
    })
    return { ok: false, steps }
  }

  await oa.forgetToken()
  try {
    await oa.accessToken(true)
  } catch (err) {
    steps.push({ key: "access_token", ok: false, detail: describeError(err) })
    return { ok: false, steps }
  }

  steps.push({
    key: "access_token",
    ok: true,
    detail: "A fresh WeChat access token was issued for this Official Account.",
  })
  steps.push({
    key: "webhook",
    ok: true,
    detail: `WeChat delivers to ${String(wechatMeta(account).webhook_url ?? "the callback URL shown on this card")}. That URL is set in the Official Account console and is not changed by this action.`,
  })
  return { ok: true, steps }
}

/**
 * Read-only diagnosis, in the same `{ ok, checks }` shape the Meta health check
 * returns so the connected-account row renders all channels identically.
 */
export async function wechatHealth(
  account: ChannelAccount
): Promise<{ ok: boolean; checks: HealthCheck[] }> {
  const creds = wechatCreds(account)
  const checks: HealthCheck[] = []

  // 1. The credentials themselves.
  const oa = oaFor(account)
  if (!oa) {
    checks.push({
      key: "app_credentials",
      ok: false,
      severity: "error",
      detail: "No AppID / AppSecret is stored — reconnect this Official Account.",
    })
    return { ok: false, checks }
  }

  let credsOk = false
  try {
    await oa.callbackIps()
    credsOk = true
    checks.push({
      key: "app_credentials",
      ok: true,
      severity: "error",
      detail: `WeChat accepted the credentials for AppID ${account.business_account_id ?? creds.app_id ?? ""}.`,
    })
  } catch (err) {
    checks.push({
      key: "app_credentials",
      ok: false,
      severity: "error",
      detail: describeError(err),
    })
  }

  // 2. The console side. WeChat exposes no way to read back the configured
  //    server URL, so the only honest evidence is whether it has ever verified
  //    ours (GET handshake) and whether messages have arrived since.
  const meta = wechatMeta(account)
  const verifiedAt = typeof meta.verified_at === "string" ? meta.verified_at : null
  checks.push(
    verifiedAt
      ? {
          key: "webhook",
          ok: true,
          severity: "error",
          detail: `WeChat verified this callback URL at ${verifiedAt.replace("T", " ").slice(0, 19)} UTC.`,
        }
      : {
          key: "webhook",
          ok: false,
          severity: "error",
          detail:
            "WeChat has never verified this callback URL. Paste the URL and Token from this card into the Official Account console (Settings & Development → Basic configuration → Server configuration) and press Submit.",
        }
  )

  // 3. Safe mode needs the AES key, or every delivery fails to decrypt.
  if (meta.encrypt_mode === "safe" && !creds.encoding_aes_key) {
    checks.push({
      key: "encrypt_mode",
      ok: false,
      severity: "error",
      detail:
        "This account is marked as running in safe mode but no EncodingAESKey is stored — reconnect it with the key from the console.",
    })
  }

  // 4. Background pipeline — shared with the Meta check so the copy and the
  //    stuck-job thresholds cannot drift apart.
  checks.push(await queueWorkerCheck())

  // 5. Last inbound message (informational).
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
      : credsOk
        ? "No inbound message has ever been stored for this account."
        : "No inbound message has ever been stored for this account.",
  })

  return { ok: checks.every((c) => c.ok || c.severity === "info"), checks }
}
