import type { ChannelAccount, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { encryptJson } from "@/lib/crypto"
import { HttpError } from "@/lib/api"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"
import { GRAPH_BASE } from "@/modules/whatsapp/services/cloud-api"
import {
  graphErrorMessage,
  graphGetWithToken,
  registerAppWebhook,
  subscribePage,
} from "@/modules/inbox/services/meta-subscription"

/**
 * Instagram + Messenger connect flows — port of InboxSetupController
 * (embeddedSignupInstagram / embeddedSignupMessenger / manualInstagram /
 * manualMessenger).
 *
 * Persisted shape (what meta-inbound.ts resolveChannelAccount + the send
 * drivers in channel-driver.ts expect):
 *   instagram: credentials { access_token, instagram_account_id }
 *              meta_json   { instagram_page_id, instagram_account_id, facebook_page_id }
 *   messenger: credentials { page_access_token }
 *              meta_json   { page_id }
 * `instagram_page_id` is the IG account id — it matches the webhook `entry.id`.
 */

type Json = Record<string, unknown>

export interface ConnectResult {
  success: true
  connected: number
  name?: string
  warnings: string[]
}

const NOT_CONFIGURED =
  "Meta App credentials are not configured. Please ask your administrator to configure them in Admin → Integrations → Meta App."
const APP_SUB_FAILED =
  "Webhook registration with Meta failed — inbound messages will NOT arrive until it succeeds: "

async function oauthGet(params: Record<string, string>): Promise<{ ok: boolean; json: Json }> {
  const res = await fetch(`${GRAPH_BASE}/oauth/access_token?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(30_000),
  })
  const text = await res.text()
  let json: Json = {}
  try {
    json = text ? (JSON.parse(text) as Json) : {}
  } catch {
    /* keep {} */
  }
  return { ok: res.ok, json }
}

async function exchangeCodeForToken(code: string): Promise<string | null> {
  const meta = await resolveMetaLoose()
  if (!meta?.appId || !meta.appSecret) return null
  try {
    const res = await oauthGet({
      client_id: meta.appId,
      client_secret: meta.appSecret,
      code,
      redirect_uri: "",
    })
    if (!res.ok || !res.json.access_token) {
      console.warn("[meta-connect] code exchange failed", { response: res.json })
      return null
    }
    return String(res.json.access_token)
  } catch (e) {
    console.warn("[meta-connect] code exchange exception", { error: (e as Error).message })
    return null
  }
}

/** Short-lived → long-lived user token; returns the input when it cannot be exchanged. */
async function exchangeForLongLivedToken(shortToken: string): Promise<string> {
  const meta = await resolveMetaLoose()
  if (!meta?.appId || !meta.appSecret) return shortToken
  try {
    const res = await oauthGet({
      grant_type: "fb_exchange_token",
      client_id: meta.appId,
      client_secret: meta.appSecret,
      fb_exchange_token: shortToken,
    })
    return res.ok && res.json.access_token ? String(res.json.access_token) : shortToken
  } catch {
    return shortToken
  }
}

async function safeGraphGet(path: string, token: string, query: Record<string, string>) {
  try {
    return await graphGetWithToken(path, token, query)
  } catch (e) {
    return { ok: false, status: 0, json: { error: { message: (e as Error).message } } as Json }
  }
}

function metaOf(account: ChannelAccount): Json {
  return account.meta_json && typeof account.meta_json === "object" ? (account.meta_json as Json) : {}
}

/** `whereJsonContains('meta_json->key', id)` within one workspace + channel. */
async function findExisting(
  workspaceId: number,
  channel: "instagram" | "messenger",
  key: "instagram_page_id" | "page_id",
  id: string
): Promise<ChannelAccount | null> {
  const accounts = await prisma.channelAccount.findMany({
    where: { workspace_id: workspaceId, channel },
    orderBy: { id: "asc" },
  })
  return accounts.find((a) => String(metaOf(a)[key] ?? "") === id) ?? null
}

async function upsertAccount(
  workspaceId: number,
  channel: "instagram" | "messenger",
  existing: ChannelAccount | null,
  displayName: string,
  credentials: Record<string, string>,
  metaJson: Json
): Promise<void> {
  if (existing) {
    // Merge meta_json so an assigned ai_chatbot_id is preserved on re-connect.
    await prisma.channelAccount.update({
      where: { id: existing.id },
      data: {
        credentials: encryptJson(credentials),
        meta_json: { ...metaOf(existing), ...metaJson } as Prisma.InputJsonValue,
        status: "active",
      },
    })
    return
  }
  await prisma.channelAccount.create({
    data: {
      workspace_id: workspaceId,
      channel,
      provider: "meta",
      display_name: displayName.slice(0, 128),
      credentials: encryptJson(credentials),
      meta_json: metaJson as Prisma.InputJsonValue,
      status: "active",
    },
  })
}

// ── Embedded (Facebook Login for Business) ───────────────────────────────────

async function requireAppConfigured(): Promise<void> {
  const meta = await resolveMetaLoose()
  if (!meta?.appId) throw new HttpError(422, NOT_CONFIGURED)
}

export async function connectInstagramEmbedded(
  workspaceId: number,
  code: string
): Promise<ConnectResult> {
  await requireAppConfigured()

  // Ensure the Meta App delivers `instagram` webhook events to our endpoint.
  const warnings: string[] = []
  const appSub = await registerAppWebhook("instagram")
  if (!appSub.ok) warnings.push(APP_SUB_FAILED + appSub.error)

  const accessToken = await exchangeCodeForToken(code)
  if (!accessToken) throw new HttpError(422, "Failed to exchange authorization code with Meta.")
  const longToken = await exchangeForLongLivedToken(accessToken)

  const pagesRes = await safeGraphGet("me/accounts", longToken, {
    fields: "id,name,access_token,instagram_business_account{id,name,username}",
    limit: "50",
  })
  if (!pagesRes.ok) {
    console.warn("[meta-connect] instagram pages fetch failed", { workspaceId, response: pagesRes.json })
    throw new HttpError(
      422,
      `Could not fetch your Facebook pages: ${graphErrorMessage(pagesRes.json) ?? "unknown error"}`
    )
  }

  const pages = Array.isArray(pagesRes.json.data) ? (pagesRes.json.data as Json[]) : []
  let connected = 0

  for (const page of pages) {
    const ig = page.instagram_business_account as Json | undefined
    if (!ig || !ig.id) continue

    const pageToken = typeof page.access_token === "string" && page.access_token ? page.access_token : longToken
    const pageId = String(page.id ?? "")
    const igId = String(ig.id)
    const name = String(ig.username ?? ig.name ?? page.name ?? igId)

    // Without the page subscription Meta never delivers inbound Instagram messages.
    const pageSub = await subscribePage(pageId, pageToken, "instagram")
    if (!pageSub.ok) {
      warnings.push(
        `Page ${pageId} could not be subscribed to messaging webhooks — inbound messages for it will NOT arrive: ${pageSub.error}`
      )
    }

    const existing = await findExisting(workspaceId, "instagram", "instagram_page_id", igId)
    await upsertAccount(
      workspaceId,
      "instagram",
      existing,
      name,
      { access_token: pageToken, instagram_account_id: igId },
      { instagram_page_id: igId, instagram_account_id: igId, facebook_page_id: pageId }
    )
    connected++
  }

  if (connected === 0) {
    throw new HttpError(
      422,
      pages.length === 0
        ? "No Facebook Pages were returned. Make sure you granted page access during authorization and your Meta App has the pages_show_list permission in its Social config."
        : `No Instagram Business accounts were found on your ${pages.length} authorized page(s). To fix this: (1) Go to Meta Business Suite → your Facebook Page → Linked Accounts → link your Instagram account. (2) Make sure your Instagram is a Professional (Business or Creator) account. (3) Ensure your Social Embedded Signup config includes the instagram_basic permission.`
    )
  }

  return { success: true, connected, warnings }
}

export async function connectMessengerEmbedded(
  workspaceId: number,
  code: string
): Promise<ConnectResult> {
  await requireAppConfigured()

  // Ensure the Meta App delivers `page` (Messenger) webhook events to our endpoint.
  const warnings: string[] = []
  const appSub = await registerAppWebhook("page")
  if (!appSub.ok) warnings.push(APP_SUB_FAILED + appSub.error)

  const accessToken = await exchangeCodeForToken(code)
  if (!accessToken) throw new HttpError(422, "Failed to exchange authorization code with Meta.")
  const longToken = await exchangeForLongLivedToken(accessToken)

  const pagesRes = await safeGraphGet("me/accounts", longToken, {
    fields: "id,name,access_token",
    limit: "50",
  })
  if (!pagesRes.ok) {
    console.warn("[meta-connect] messenger pages fetch failed", { workspaceId, response: pagesRes.json })
    throw new HttpError(
      422,
      `Could not fetch your Facebook pages: ${graphErrorMessage(pagesRes.json) ?? "unknown error"}`
    )
  }

  const pages = Array.isArray(pagesRes.json.data) ? (pagesRes.json.data as Json[]) : []
  let connected = 0

  for (const page of pages) {
    const pageId = String(page.id ?? "")
    if (!pageId) continue
    const pageName = String(page.name ?? pageId)
    let pageToken = typeof page.access_token === "string" ? page.access_token : ""

    // A PAGE access token is mandatory: it authorises send() and the User
    // Profile API. Never fall back to the user token — it cannot resolve
    // page-scoped PSIDs and yields Graph error 100.
    if (!pageToken) {
      const tokenRes = await safeGraphGet(encodeURIComponent(pageId), longToken, {
        fields: "access_token",
      })
      pageToken = typeof tokenRes.json.access_token === "string" ? tokenRes.json.access_token : ""
    }
    if (!pageToken) {
      console.warn("[meta-connect] messenger: no page access token — page skipped", {
        workspaceId,
        page_id: pageId,
      })
      continue
    }

    const pageSub = await subscribePage(pageId, pageToken, "page")
    if (!pageSub.ok) {
      warnings.push(
        `Page ${pageId} (${pageName}) could not be subscribed to messaging webhooks — inbound messages for it will NOT arrive: ${pageSub.error}`
      )
    }

    const existing = await findExisting(workspaceId, "messenger", "page_id", pageId)
    await upsertAccount(
      workspaceId,
      "messenger",
      existing,
      pageName,
      { page_access_token: pageToken },
      { page_id: pageId }
    )
    connected++
  }

  if (connected === 0) {
    throw new HttpError(
      422,
      "No Facebook Pages found on your account. Make sure you manage at least one Facebook Page."
    )
  }

  return { success: true, connected, warnings }
}

// ── Manual (own Meta App credentials) ────────────────────────────────────────

async function wireWebhooks(pageId: string, pageToken: string, object: "page" | "instagram") {
  // Same as the embedded flow; failures are surfaced to the user as warnings.
  const warnings: string[] = []
  const appSub = await registerAppWebhook(object)
  if (!appSub.ok) warnings.push(APP_SUB_FAILED + appSub.error)
  const pageSub = await subscribePage(pageId, pageToken, object)
  if (!pageSub.ok) {
    warnings.push(
      `Page ${pageId} could not be subscribed to messaging webhooks — inbound messages for it will NOT arrive: ${pageSub.error}`
    )
  }
  return warnings
}

export async function connectInstagramManual(
  workspaceId: number,
  rawPageId: string,
  rawToken: string
): Promise<ConnectResult> {
  const pageId = rawPageId.trim()
  const token = await exchangeForLongLivedToken(rawToken.trim())

  const pageRes = await safeGraphGet(encodeURIComponent(pageId), token, {
    fields: "id,name,access_token,instagram_business_account{id,name,username}",
  })
  if (!pageRes.ok) {
    console.warn("[meta-connect] instagram manual: page fetch failed", { workspaceId, pageId })
    throw new HttpError(
      422,
      `Could not fetch the Facebook Page: ${graphErrorMessage(pageRes.json) ?? "unknown error"}` +
        " — check the Page ID and that the token has the pages_show_list, instagram_basic and instagram_manage_messages permissions."
    )
  }

  const page = pageRes.json
  const ig = page.instagram_business_account as Json | undefined
  if (!ig || !ig.id) {
    throw new HttpError(
      422,
      "No Instagram Business account is linked to this Facebook Page. Link your Instagram professional account to the Page in Meta Business Suite → Linked Accounts, then try again."
    )
  }

  const pageToken = typeof page.access_token === "string" && page.access_token ? page.access_token : token
  const igId = String(ig.id)
  const name = String(ig.username ?? ig.name ?? page.name ?? igId)

  const warnings = await wireWebhooks(pageId, pageToken, "instagram")

  const existing = await findExisting(workspaceId, "instagram", "instagram_page_id", igId)
  await upsertAccount(
    workspaceId,
    "instagram",
    existing,
    name,
    { access_token: pageToken, instagram_account_id: igId },
    {
      instagram_page_id: igId,
      instagram_account_id: igId,
      facebook_page_id: pageId,
      connected_via: "manual",
    }
  )

  return { success: true, connected: 1, name, warnings }
}

export async function connectMessengerManual(
  workspaceId: number,
  rawPageId: string,
  rawToken: string
): Promise<ConnectResult> {
  const pageId = rawPageId.trim()
  const token = await exchangeForLongLivedToken(rawToken.trim())

  const pageRes = await safeGraphGet(encodeURIComponent(pageId), token, {
    fields: "id,name,access_token",
  })
  if (!pageRes.ok) {
    console.warn("[meta-connect] messenger manual: page fetch failed", { workspaceId, pageId })
    throw new HttpError(
      422,
      `Could not fetch the Facebook Page: ${graphErrorMessage(pageRes.json) ?? "unknown error"}` +
        " — check the Page ID and that the token has the pages_show_list and pages_messaging permissions."
    )
  }

  const page = pageRes.json
  const pageName = String(page.name ?? pageId)
  let pageToken = typeof page.access_token === "string" ? page.access_token : ""

  // If the page node didn't expose a token, the pasted token may itself be a
  // Page token — accept it only when /me resolves to this page.
  if (!pageToken) {
    const me = await safeGraphGet("me", token, { fields: "id" })
    if (me.ok && String(me.json.id ?? "") === pageId) pageToken = token
  }
  if (!pageToken) {
    throw new HttpError(
      422,
      "The token provided is not a Page Access Token for this Page and no Page token could be derived from it. Generate a Page Access Token for this Page and try again."
    )
  }

  const warnings = await wireWebhooks(pageId, pageToken, "page")

  const existing = await findExisting(workspaceId, "messenger", "page_id", pageId)
  await upsertAccount(
    workspaceId,
    "messenger",
    existing,
    pageName,
    { page_access_token: pageToken },
    { page_id: pageId, connected_via: "manual" }
  )

  return { success: true, connected: 1, name: pageName, warnings }
}
