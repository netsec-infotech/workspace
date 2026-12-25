import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { encrypt, decrypt, encryptJson, decryptJson, randomToken } from "@/lib/crypto"
import { dispatch, QUEUES } from "@/lib/queue"
import { HttpError } from "@/lib/api"
import {
  CloudApi,
  GRAPH_BASE,
} from "@/modules/whatsapp/services/cloud-api"
import {
  appAccessToken,
  globalVerifyToken,
  hashWebhookToken,
  resolveSystemMetaCredentials,
  type MetaSystemCredentials,
} from "@/modules/whatsapp/services/webhook-security"

/**
 * WhatsApp Embedded Signup — port of WhatsappEmbeddedSignupController.php.
 *
 * Flow: OAuth code → short-lived token → long-lived token → persist WABA +
 * phone numbers + ChannelAccount, subscribe the Meta App to the WABA's webhooks,
 * register the phone number(s), and kick off an initial template sync.
 */

type Json = Record<string, unknown>

export interface EmbeddedSignupParams {
  workspaceId: number
  code: string
  wabaId: string
  phoneNumberId?: string | null
}

export interface EmbeddedSignupResult {
  success: true
  waba_id: string
  name: string
  phone_count: number
  sync_error: string | null
  webhook_warning: string | null
}

const GLOBAL_WEBHOOK_PATH = "/api/webhooks/whatsapp/global"
const PER_WABA_WEBHOOK_PATH = "/api/webhooks/whatsapp"

function appBaseUrl(): string {
  return env.appUrl.replace(/\/+$/, "")
}

/** Shared global callback — every embedded-signup WABA uses this one URL. */
export function whatsappGlobalWebhookUrl(): string {
  return appBaseUrl() + GLOBAL_WEBHOOK_PATH
}

/** Per-WABA callback (`route('webhooks.whatsapp.receive', ['token' => …])`) — manual connects. */
export function whatsappWebhookUrl(token: string): string {
  return `${appBaseUrl()}${PER_WABA_WEBHOOK_PATH}/${token}`
}

// ---------------------------------------------------------------------------
// Webhook verify token at rest
// ---------------------------------------------------------------------------

/**
 * Laravel casts `webhook_verify_token` as `encrypted`; lookups go through
 * `webhook_verify_token_hash`, so the column itself never needs to be queried.
 * We store it encrypted too.
 */
export function encryptWebhookToken(token: string): string {
  return encrypt(token)
}

/**
 * Read a stored verify token. Handles three shapes:
 *  - encrypted by this app (AES-GCM)            → decrypted value
 *  - plaintext written by earlier builds        → returned as-is
 *  - a Laravel `encrypted` cast payload (APP_KEY, unreadable here) → null, so
 *    the UI never shows ciphertext as if it were the token.
 */
export function readWebhookToken(stored: string | null | undefined): string | null {
  if (!stored) return null
  try {
    const plain = decrypt(stored)
    if (plain) return plain
  } catch {
    /* not ours — fall through */
  }
  try {
    const decoded = JSON.parse(Buffer.from(stored, "base64").toString("utf8")) as Json
    if (decoded && typeof decoded === "object" && "iv" in decoded && "value" in decoded && "mac" in decoded) {
      return null
    }
  } catch {
    /* not a Laravel payload */
  }
  return stored
}

async function graphGet(url: string, params: Record<string, string>): Promise<{ ok: boolean; status: number; json: Json }> {
  const qs = new URLSearchParams(params)
  const res = await fetch(`${url}?${qs}`, { signal: AbortSignal.timeout(30_000) })
  const text = await res.text()
  let json: Json = {}
  try {
    json = text ? (JSON.parse(text) as Json) : {}
  } catch {
    /* keep {} */
  }
  return { ok: res.ok, status: res.status, json }
}

function metaError(json: Json): string {
  const err = json.error as Json | undefined
  return (
    (err?.error_user_msg as string) ??
    (err?.message as string) ??
    "unknown error"
  )
}

/** Resolve the token stored on a WABA row (system_user_token preferred). */
function wabaStoredToken(waba: { credentials: string | null }): string | null {
  const creds = decryptJson<Record<string, string>>(waba.credentials) ?? {}
  return creds.system_user_token || creds.access_token || null
}

/**
 * Access token for Graph management calls against a WABA: its own stored token,
 * falling back to the platform system-user token.
 */
export async function metaAccessTokenForWaba(waba: { credentials: string | null }): Promise<string> {
  const stored = wabaStoredToken(waba)
  if (stored) return stored
  const meta = await resolveSystemMetaCredentials()
  return meta?.systemUserToken ?? ""
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export async function runEmbeddedSignup(
  params: EmbeddedSignupParams
): Promise<EmbeddedSignupResult> {
  const { workspaceId, code, wabaId, phoneNumberId } = params

  const meta = await resolveSystemMetaCredentials()
  if (!meta || !meta.appId || !meta.appSecret) {
    throw new HttpError(
      422,
      "Meta App credentials are not configured. Please ask your administrator to configure them in Admin → Integrations → Meta App."
    )
  }

  const redirectUri = env.appUrl.replace(/\/+$/, "")

  // Exchange the short-lived auth code for an access token.
  const baseTokenParams: Record<string, string> = {
    client_id: meta.appId,
    client_secret: meta.appSecret,
    code,
  }
  let tokenRes = await graphGet(`${GRAPH_BASE}/oauth/access_token`, {
    ...baseTokenParams,
    ...(redirectUri ? { redirect_uri: redirectUri } : {}),
  })

  // Some Meta app configs reject redirect_uri on embedded-signup codes — retry without it.
  if ((!tokenRes.ok || !tokenRes.json.access_token) && redirectUri) {
    tokenRes = await graphGet(`${GRAPH_BASE}/oauth/access_token`, baseTokenParams)
  }

  if (!tokenRes.ok || !tokenRes.json.access_token) {
    console.warn("[wa-embedded-signup] code exchange failed", { workspaceId, json: tokenRes.json })
    throw new HttpError(422, `Failed to exchange authorization code: ${metaError(tokenRes.json)}`)
  }

  const shortToken = String(tokenRes.json.access_token)

  // Exchange short-lived token for a long-lived token.
  const longRes = await graphGet(`${GRAPH_BASE}/oauth/access_token`, {
    grant_type: "fb_exchange_token",
    client_id: meta.appId,
    client_secret: meta.appSecret,
    fb_exchange_token: shortToken,
  })
  const accessToken =
    longRes.ok && longRes.json.access_token ? String(longRes.json.access_token) : shortToken

  // Fetch WABA details from Meta.
  const wabaRes = await graphGet(`${GRAPH_BASE}/${wabaId}`, {
    access_token: accessToken,
    fields: "id,name,currency,timezone_id",
  })
  if (!wabaRes.ok) {
    console.warn("[wa-embedded-signup] WABA fetch failed", { workspaceId, wabaId, json: wabaRes.json })
    throw new HttpError(422, `Connected but could not fetch WABA details: ${metaError(wabaRes.json)}`)
  }
  const wabaData = wabaRes.json

  // Guard: WABA cannot be claimed by two workspaces.
  const conflicting = await prisma.whatsappBusinessAccount.findFirst({
    where: { waba_id: wabaId, workspace_id: { not: workspaceId } },
  })
  if (conflicting) {
    throw new HttpError(409, "This WhatsApp Business Account is already connected to another workspace.")
  }

  const existing = await prisma.whatsappBusinessAccount.findUnique({ where: { waba_id: wabaId } })
  const verifyToken = readWebhookToken(existing?.webhook_verify_token) ?? randomToken(36)
  const existingMeta = (existing?.meta_json as Json | null) ?? {}

  const credentials = encryptJson({
    system_user_token: accessToken,
    access_token: accessToken,
    token_source: "embedded_signup",
  })
  const metaJson: Json = {
    ...existingMeta,
    display_name: (wabaData.name as string) ?? wabaId,
    currency: (wabaData.currency as string) ?? null,
    timezone_id: (wabaData.timezone_id as string) ?? null,
    connected_via: "embedded_signup",
  }

  const waba = await prisma.whatsappBusinessAccount.upsert({
    where: { waba_id: wabaId },
    create: {
      workspace_id: workspaceId,
      waba_id: wabaId,
      credentials,
      webhook_verify_token: encryptWebhookToken(verifyToken),
      webhook_verify_token_hash: hashWebhookToken(verifyToken),
      status: "active",
      meta_json: metaJson as never,
    },
    update: {
      workspace_id: workspaceId,
      credentials,
      webhook_verify_token: encryptWebhookToken(verifyToken),
      webhook_verify_token_hash: hashWebhookToken(verifyToken),
      status: "active",
      meta_json: metaJson as never,
    },
  })

  // Subscribe the Meta App to this WABA and register the global callback URL.
  const webhookError = await subscribeWabaWebhooks(wabaId, accessToken, meta)

  // Sync phone numbers (user token → app token → system user token).
  let phoneCount = 0
  let syncError: string | null = null
  try {
    phoneCount = await syncPhoneNumbers(waba, accessToken, meta)
  } catch (e) {
    syncError = (e as Error).message
    console.warn("[wa-embedded-signup] phone sync failed", { workspaceId, wabaId, error: syncError })
  }

  // If a specific session phone number was chosen, attach + register it explicitly.
  if (phoneNumberId) {
    try {
      const details = await CloudApi.fetchPhoneNumberDetails(phoneNumberId, accessToken)
      await attachPhoneNumber(waba, phoneNumberId, details ?? { id: phoneNumberId })
      await registerNumber(phoneNumberId, accessToken)
      phoneCount = Math.max(phoneCount, 1)
    } catch (e) {
      console.warn("[wa-embedded-signup] session phone attach failed", {
        phoneNumberId,
        error: (e as Error).message,
      })
    }
  }

  if (phoneCount > 0) {
    await dispatch(QUEUES.whatsapp, "syncTemplates", { wabaDbId: waba.id }).catch(() => {})
  }

  const warnings = [
    webhookError,
    syncError,
    phoneCount === 0
      ? "No phone numbers were synced. Use Sync from Meta on Channel Setup or reconnect."
      : null,
  ].filter(Boolean) as string[]

  return {
    success: true,
    waba_id: wabaId,
    name: (wabaData.name as string) ?? wabaId,
    phone_count: phoneCount,
    sync_error: syncError,
    webhook_warning: warnings.length ? warnings.join(" ") : null,
  }
}

// ---------------------------------------------------------------------------
// Manual connect
// ---------------------------------------------------------------------------

export interface ManualConnectParams {
  workspaceId: number
  wabaId: string
  accessToken: string
  phoneNumberId?: string | null
}

export interface ManualConnectResult extends EmbeddedSignupResult {
  webhook_url: string
  webhook_verify_token: string
}

/**
 * Manually connect a WABA with credentials pasted from the user's own Meta App
 * (WABA ID + permanent System User token) — mirrors
 * WhatsappEmbeddedSignupController@manual. Same as runEmbeddedSignup minus the
 * OAuth code exchange: the pasted token is validated against Graph and stored.
 */
export async function runManualConnect(params: ManualConnectParams): Promise<ManualConnectResult> {
  const { workspaceId } = params
  const accessToken = params.accessToken.trim()
  const wabaId = params.wabaId.trim()
  const phoneNumberId = params.phoneNumberId?.trim() || null

  // Validate the token by fetching the WABA it claims access to.
  let wabaRes: { ok: boolean; status: number; json: Json }
  try {
    wabaRes = await graphGet(`${GRAPH_BASE}/${encodeURIComponent(wabaId)}`, {
      access_token: accessToken,
      fields: "id,name,currency,timezone_id",
    })
  } catch (e) {
    wabaRes = { ok: false, status: 0, json: { error: { message: (e as Error).message } } }
  }
  if (!wabaRes.ok) {
    console.warn("[wa-manual-connect] WABA fetch failed", { workspaceId, wabaId, json: wabaRes.json })
    const err = wabaRes.json.error as Json | undefined
    throw new HttpError(
      422,
      `Could not verify the WABA with Meta: ${(err?.message as string) ?? "unknown error"}` +
        " — check the WABA ID and that the token has the whatsapp_business_management and whatsapp_business_messaging permissions."
    )
  }
  const wabaData = wabaRes.json

  // Guard: a WABA cannot be claimed by two workspaces.
  const conflicting = await prisma.whatsappBusinessAccount.findFirst({
    where: { waba_id: wabaId, workspace_id: { not: workspaceId } },
    select: { id: true },
  })
  if (conflicting) {
    throw new HttpError(409, "This WhatsApp Business Account is already connected to another workspace.")
  }

  const existing = await prisma.whatsappBusinessAccount.findFirst({
    where: { waba_id: wabaId, workspace_id: workspaceId },
  })
  // Laravel uses Str::random(48); base64url of 36 bytes is the same length.
  const verifyToken = readWebhookToken(existing?.webhook_verify_token) ?? randomToken(36)
  const existingMeta = (existing?.meta_json as Json | null) ?? {}

  const credentials = encryptJson({
    system_user_token: accessToken,
    access_token: accessToken,
    token_source: "manual",
  })
  const metaJson: Json = {
    ...existingMeta,
    display_name: (wabaData.name as string) ?? wabaId,
    currency: (wabaData.currency as string) ?? null,
    timezone_id: (wabaData.timezone_id as string) ?? null,
    connected_via: "manual",
  }
  const row = {
    credentials,
    webhook_verify_token: encryptWebhookToken(verifyToken),
    webhook_verify_token_hash: hashWebhookToken(verifyToken),
    status: "active" as const,
    meta_json: metaJson as never,
  }

  const waba = existing
    ? await prisma.whatsappBusinessAccount.update({ where: { id: existing.id }, data: row })
    : await prisma.whatsappBusinessAccount.create({
        data: { workspace_id: workspaceId, waba_id: wabaId, ...row },
      })

  const meta = await resolveSystemMetaCredentials()
  const hasAppCreds = Boolean(meta?.appId && meta.appSecret)

  // Best-effort webhook wiring. With platform Meta App credentials we reuse the
  // embedded-signup registration (app subscription + global callback). Without
  // them we can only subscribe the token's own app to the WABA — the callback
  // URL must be configured in the user's Meta App dashboard.
  let webhookWarning: string | null
  if (hasAppCreds && meta) {
    webhookWarning = await subscribeWabaWebhooks(wabaId, accessToken, meta)
  } else {
    webhookWarning =
      "Add the webhook URL and verify token shown on this page to your Meta App → WhatsApp → Configuration so inbound messages reach the inbox."
    try {
      const subRes = await graphPost(`${GRAPH_BASE}/${wabaId}/subscribed_apps`, {
        access_token: accessToken,
      })
      if (!subRes.ok) {
        console.warn("[wa-manual-connect] subscribed_apps failed", { wabaId, response: subRes.json })
      }
    } catch (e) {
      console.warn("[wa-manual-connect] subscribed_apps call failed", {
        wabaId,
        error: (e as Error).message,
      })
    }
  }

  const syncMeta: MetaSystemCredentials = meta ?? {
    appId: null,
    appSecret: null,
    systemUserToken: null,
    configIdWhatsapp: null,
  }

  let phoneCount = 0
  let syncError: string | null = null
  try {
    phoneCount = await syncPhoneNumbers(waba, accessToken, syncMeta)
  } catch (e) {
    syncError = (e as Error).message
    console.warn("[wa-manual-connect] phone sync failed", { workspaceId, wabaId, error: syncError })
  }

  if (phoneNumberId) {
    try {
      const details = await CloudApi.fetchPhoneNumberDetails(phoneNumberId, accessToken)
      await attachPhoneNumber(waba, phoneNumberId, details ?? { id: phoneNumberId })
      await registerNumber(phoneNumberId, accessToken)
      phoneCount = Math.max(phoneCount, 1)
    } catch (e) {
      console.warn("[wa-manual-connect] phone attach failed", {
        phoneNumberId,
        error: (e as Error).message,
      })
    }
  }

  if (phoneCount > 0) {
    await dispatch(QUEUES.whatsapp, "syncTemplates", { wabaDbId: waba.id }).catch(() => {})
  }

  const warnings = [
    webhookWarning,
    syncError,
    phoneCount === 0
      ? "No phone numbers were synced. Check the Phone Number ID or use Sync from Meta on Channel Setup."
      : null,
  ].filter(Boolean) as string[]

  return {
    success: true,
    waba_id: wabaId,
    name: (wabaData.name as string) ?? wabaId,
    phone_count: phoneCount,
    sync_error: syncError,
    webhook_warning: warnings.length ? warnings.join(" ") : null,
    webhook_url: whatsappWebhookUrl(verifyToken),
    webhook_verify_token: verifyToken,
  }
}

// ---------------------------------------------------------------------------
// Webhook subscription
// ---------------------------------------------------------------------------

/**
 * Subscribe the Meta App to a WABA's events and register the global callback URL.
 * Returns an error string on failure (best-effort — never throws).
 */
export async function subscribeWabaWebhooks(
  wabaId: string,
  userToken: string,
  meta: MetaSystemCredentials
): Promise<string | null> {
  const appId = meta.appId!
  const appSecret = meta.appSecret!
  const appToken = appAccessToken(appId, appSecret)

  // Step 1: subscribe our app to this WABA's events (app token, then user token).
  try {
    const subRes = await graphPost(`${GRAPH_BASE}/${wabaId}/subscribed_apps`, {
      access_token: appToken,
    })
    if (!subRes.ok) {
      const fallback = await graphPost(`${GRAPH_BASE}/${wabaId}/subscribed_apps`, {
        access_token: userToken,
      })
      if (!fallback.ok) {
        console.warn("[wa-embedded-signup] subscribed_apps failed", {
          wabaId,
          appResponse: subRes.json,
          userResponse: fallback.json,
        })
      }
    }
  } catch (e) {
    console.warn("[wa-embedded-signup] subscribed_apps call failed", {
      wabaId,
      error: (e as Error).message,
    })
  }

  // Step 2: register the global webhook callback URL for the whole Meta App.
  try {
    const callbackUrl = env.appUrl.replace(/\/+$/, "") + GLOBAL_WEBHOOK_PATH
    const gVerify = globalVerifyToken(appId, appSecret)

    const res = await graphPost(`${GRAPH_BASE}/${appId}/subscriptions`, {
      access_token: appToken,
      object: "whatsapp_business_account",
      callback_url: callbackUrl,
      verify_token: gVerify,
      fields:
        "messages,message_template_status_update,phone_number_name_update,phone_number_quality_update,account_update",
    })

    if (!res.ok) {
      const err = res.json.error as Json | undefined
      const errMsg = (err?.message as string) ?? "unknown error"
      const errCode = (err?.code as number) ?? res.status
      console.warn("[wa-embedded-signup] app subscription registration failed", {
        wabaId,
        callbackUrl,
        errorCode: errCode,
        errorMsg: errMsg,
      })
      return `Webhook registration with Meta failed (code ${errCode}): ${errMsg}.`
    }
  } catch (e) {
    console.warn("[wa-embedded-signup] app subscription registration exception", {
      wabaId,
      error: (e as Error).message,
    })
    return `Webhook registration with Meta failed: ${(e as Error).message}. Messages will not be received until this is resolved.`
  }

  return null
}

async function graphPost(url: string, body: Record<string, string>): Promise<{ ok: boolean; status: number; json: Json }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  })
  const text = await res.text()
  let json: Json = {}
  try {
    json = text ? (JSON.parse(text) as Json) : {}
  } catch {
    /* keep {} */
  }
  return { ok: res.ok, status: res.status, json }
}

// ---------------------------------------------------------------------------
// Phone number sync
// ---------------------------------------------------------------------------

/**
 * Sync all phone numbers for a WABA from Meta. Tries the user token, then the
 * app token, then the platform system-user token. Attaches + registers each.
 * Returns the number of phones synced. Throws if every token errored.
 */
export async function syncPhoneNumbers(
  waba: { id: number; waba_id: string; workspace_id: number; credentials: string | null },
  userToken: string,
  meta: MetaSystemCredentials
): Promise<number> {
  const candidateTokens = Array.from(
    new Set(
      [
        userToken,
        meta.appId && meta.appSecret ? appAccessToken(meta.appId, meta.appSecret) : null,
        meta.systemUserToken,
      ].filter(Boolean) as string[]
    )
  )

  let rows: Json[] = []
  let lastError: string | null = null
  for (const token of candidateTokens) {
    try {
      rows = await CloudApi.fetchWabaPhoneNumbers(waba.waba_id, token) as Json[]
      if (rows.length > 0) break
    } catch (e) {
      lastError = (e as Error).message
    }
  }

  if (rows.length === 0 && lastError) {
    throw new Error(lastError)
  }

  let count = 0
  for (const row of rows) {
    const id = row.id ? String(row.id) : ""
    if (!id) continue
    const details = await CloudApi.fetchPhoneNumberDetails(id, userToken)
    const merged = details ? { ...row, ...details } : row
    await attachPhoneNumber(waba, id, merged)
    await registerNumber(id, userToken)
    count++
  }

  return count
}

/**
 * Register a phone number with the Cloud API so it leaves PENDING and becomes
 * CONNECTED. Best-effort: already-registered numbers return an error we log.
 */
export async function registerNumber(phoneNumberId: string, accessToken: string): Promise<void> {
  try {
    const result = await CloudApi.registerPhoneNumber(phoneNumberId, accessToken)
    if (!result.success) {
      console.info("[wa-embedded-signup] phone register skipped/failed", {
        phoneNumberId,
        status: result.status,
        response: result.response,
      })
    }
  } catch (e) {
    console.warn("[wa-embedded-signup] phone register exception", {
      phoneNumberId,
      error: (e as Error).message,
    })
  }
}

/**
 * Upsert a WhatsappPhoneNumber row + the inbox-facing ChannelAccount from a Meta
 * phone-number payload. Null descriptive fields are filtered so a detail-less
 * attach never overwrites values an earlier sync already populated.
 */
export async function attachPhoneNumber(
  waba: { id: number; waba_id: string; workspace_id: number },
  phoneNumberId: string,
  metaRow: Json
): Promise<void> {
  const throughput =
    metaRow.throughput && typeof metaRow.throughput === "object"
      ? (metaRow.throughput as Json)
      : {}
  const tier = metaRow.messaging_limit_tier ?? throughput.level

  const details: Record<string, string> = {}
  const set = (key: string, v: unknown) => {
    if (typeof v === "string" && v !== "") details[key] = v
  }
  set("display_phone", metaRow.display_phone_number)
  set("verified_name", metaRow.verified_name)
  set("quality_rating", metaRow.quality_rating)
  set("messaging_limit_tier", typeof tier === "string" ? tier : undefined)
  set("code_verification_status", metaRow.code_verification_status)

  // Tenant guard (stricter than Laravel's bare updateOrCreate): the phone number
  // id can come from the client (session info / manual form), so never re-point a
  // number that already belongs to another workspace's WABA.
  const owned = await prisma.whatsappPhoneNumber.findUnique({
    where: { phone_number_id: phoneNumberId },
    select: { waba: { select: { workspace_id: true } } },
  })
  if (owned && owned.waba.workspace_id !== waba.workspace_id) {
    throw new Error("This phone number is already connected to another workspace.")
  }

  await prisma.whatsappPhoneNumber.upsert({
    where: { phone_number_id: phoneNumberId },
    create: { waba_id_fk: waba.id, phone_number_id: phoneNumberId, ...details },
    update: { waba_id_fk: waba.id, ...details },
  })

  await upsertChannelAccount(waba, phoneNumberId, metaRow)
}

async function upsertChannelAccount(
  waba: { waba_id: string; workspace_id: number },
  phoneNumberId: string,
  metaRow: Json
): Promise<void> {
  const existing = await prisma.channelAccount.findFirst({
    where: { workspace_id: waba.workspace_id, phone_number_id: phoneNumberId },
  })

  const rawLabel = metaRow.verified_name ?? metaRow.display_phone_number
  const label = typeof rawLabel === "string" && rawLabel !== "" ? rawLabel.slice(0, 128) : null

  if (existing) {
    await prisma.channelAccount.update({
      where: { id: existing.id },
      data: {
        channel: "whatsapp",
        provider: "meta",
        business_account_id: waba.waba_id,
        status: "active",
        ...(label ? { display_name: label } : {}),
      },
    })
    return
  }

  await prisma.channelAccount.create({
    data: {
      workspace_id: waba.workspace_id,
      phone_number_id: phoneNumberId,
      channel: "whatsapp",
      provider: "meta",
      business_account_id: waba.waba_id,
      status: "active",
      display_name: label ?? "WhatsApp",
    },
  })
}
