import { NextResponse } from "next/server"
import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { assertWorkspaceAccess } from "@/lib/tenancy"
import { env } from "@/lib/env"
import { decryptJson } from "@/lib/crypto"
import { isDemo } from "@/lib/demo"
import {
  exchangeCode,
  facebookAppSecretProof,
  type OAuthState,
} from "@/modules/social/services/oauth"
import { jsonOf, timedFetch } from "@/modules/social/services/http"
import { getDriver } from "@/modules/social/services/drivers"
import { upsertConnectedAccount } from "@/modules/social/services/social-service"
import { SOCIAL_NETWORKS } from "@/modules/social/schemas"

type Ctx = { params: Promise<{ network: string }> }

const STATE_COOKIE = "social_oauth_state"
const ACCOUNTS_PATH = "/app/social/accounts"

function redirectBack(kind: "success" | "error", message: string): NextResponse {
  const res = NextResponse.redirect(`${env.appUrl}${ACCOUNTS_PATH}?${kind}=${encodeURIComponent(message)}`)
  res.cookies.delete(STATE_COOKIE)
  return res
}

/**
 * OAuth callback — port of SocialAccountController@callback. Verifies the CSRF
 * state, exchanges the code for tokens, discovers Facebook Pages / linked
 * Instagram Business accounts, and upserts one SocialAccount per connectable
 * profile with the access token stored encrypted.
 */
export const GET = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const { network } = await ctx.params
  const url = new URL(req.url)
  const code = url.searchParams.get("code")
  const stateParam = url.searchParams.get("state")
  const oauthError = url.searchParams.get("error")

  if (!(SOCIAL_NETWORKS as readonly string[]).includes(network)) {
    return redirectBack("error", "Unsupported network.")
  }

  if (isDemo()) {
    return redirectBack("error", "Connecting accounts is disabled in demo mode.")
  }

  if (oauthError || !code) {
    return redirectBack("error", `OAuth failed: ${oauthError ?? "No code received"}`)
  }

  // Read + verify the state cookie we set during connect (CSRF / hijack guard).
  const cookieVal = req.headers.get("cookie") ?? ""
  const stored = readStateCookie(cookieVal)
  if (!stored || !stored.state || stored.state !== stateParam) {
    return redirectBack("error", "Invalid OAuth state. Please try connecting again.")
  }

  const workspaceId = stored.workspaceId
  try {
    await assertWorkspaceAccess(workspaceId)
  } catch {
    return redirectBack("error", "You no longer have access to that workspace.")
  }

  const callbackUrl = `${env.appUrl}/api/app/social/oauth/${network}/callback`

  let tokens
  try {
    tokens = await exchangeCode(network, code, callbackUrl, stored)
  } catch (err) {
    return redirectBack("error", err instanceof Error ? err.message : "Token exchange failed.")
  }

  if (!tokens.access_token) {
    return redirectBack("error", "Failed to obtain access token.")
  }

  // Facebook / Instagram: discover Pages the user manages and upsert each.
  if (network === "facebook" || network === "instagram") {
    return handleMetaPages(network, tokens.access_token, workspaceId)
  }

  // Single-profile networks.
  const driver = getDriver(network)
  const info = driver
    ? await driver
        .fetchAccountInfo(tokens.access_token)
        .catch(() => ({ account_id: "", name: "", picture_url: null }))
    : { account_id: "", name: "", picture_url: null }

  // An empty platform id would collide across profiles — treat as a failed connect.
  if (!info.account_id) {
    return redirectBack(
      "error",
      `${capitalize(network)} did not return your account details. Please try connecting again.`
    )
  }

  await upsertConnectedAccount(workspaceId, {
    network: network as (typeof SOCIAL_NETWORKS)[number],
    account_id: info.account_id,
    name: info.name,
    picture_url: info.picture_url,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? null,
    token_expires_at: tokens.expires_in
      ? new Date(Date.now() + Number(tokens.expires_in) * 1000)
      : null,
  })

  return redirectBack("success", `${capitalize(network)} account connected.`)
})

function readStateCookie(cookieHeader: string): OAuthState | null {
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
  if (!match) return null
  const raw = decodeURIComponent(match.slice(STATE_COOKIE.length + 1))
  return decryptJson<OAuthState>(raw)
}

async function handleMetaPages(
  network: "facebook" | "instagram",
  accessToken: string,
  workspaceId: number
): Promise<NextResponse> {
  const fields =
    network === "instagram"
      ? "id,name,access_token,picture,instagram_business_account{id,name,username,profile_picture_url}"
      : "id,name,access_token,picture"

  const proof = await facebookAppSecretProof(accessToken)

  // /me/accounts is paginated — follow paging.next so users with many Pages
  // are not silently capped at the first batch (max 5 × 100).
  const pages: Array<Record<string, unknown>> = []
  const first = new URLSearchParams({ access_token: accessToken, fields, limit: "100" })
  if (proof) first.set("appsecret_proof", proof)
  let nextUrl: string | null = `https://graph.facebook.com/v19.0/me/accounts?${first.toString()}`

  for (let i = 0; i < 5 && nextUrl; i++) {
    const json: {
      error?: { message?: string }
      data?: Array<Record<string, unknown>>
      paging?: { next?: string }
    } = await jsonOf(await timedFetch(nextUrl))

    // Graph API returned an error — surface it to the user.
    if (json.error) {
      console.warn("[social] connect: /me/accounts error", {
        network,
        workspace_id: workspaceId,
        error: json.error.message ?? null,
      })
      return redirectBack(
        "error",
        `Could not fetch your ${capitalize(network)} pages: ${json.error.message ?? "Unknown Graph API error."}`
      )
    }

    pages.push(...(json.data ?? []))
    // paging.next already carries all query params. Only follow Graph URLs.
    const next = json.paging?.next ?? null
    nextUrl = next && next.startsWith("https://graph.facebook.com/") ? next : null
  }

  if (pages.length === 0) {
    return redirectBack("error", await diagnoseEmptyPages(network, accessToken, proof, workspaceId))
  }

  let connected = 0
  for (const page of pages) {
    const pageId = String(page.id ?? "")
    const pageToken = String(page.access_token ?? "")
    const picture = page.picture as { data?: { url?: string } } | undefined

    if (network === "instagram") {
      const ig = page.instagram_business_account as
        | { id?: string; name?: string; username?: string; profile_picture_url?: string }
        | undefined
      if (!ig?.id) continue // Page has no linked IG Business account — skip.

      const igName = ig.username ? `@${ig.username}` : ig.name ?? String(page.name ?? "")
      await upsertConnectedAccount(workspaceId, {
        network: "instagram",
        account_id: ig.id,
        name: igName,
        picture_url: ig.profile_picture_url ?? picture?.data?.url ?? null,
        access_token: pageToken, // page token drives IG Graph API calls
        meta: { page_id: pageId },
      })
    } else {
      await upsertConnectedAccount(workspaceId, {
        network: "facebook",
        account_id: pageId,
        name: String(page.name ?? ""),
        picture_url: picture?.data?.url ?? null,
        access_token: pageToken,
        meta: { page_id: pageId },
      })
    }
    connected++
  }

  if (connected === 0 && network === "instagram") {
    return redirectBack(
      "error",
      "No Instagram Business accounts were found linked to your Facebook Pages. Make sure your Instagram account is set to Business type and connected to a Facebook Page."
    )
  }

  return redirectBack("success", `${connected} ${capitalize(network)} account(s) connected.`)
}

/**
 * /me/accounts returned no Pages — inspect the token's actual granted
 * permissions so the user gets an actionable error instead of a generic one
 * (SocialAccountController::diagnoseEmptyPages).
 */
async function diagnoseEmptyPages(
  network: "facebook" | "instagram",
  accessToken: string,
  proof: string | null,
  workspaceId: number
): Promise<string> {
  const required =
    network === "instagram"
      ? ["pages_show_list", "instagram_basic", "instagram_content_publish"]
      : ["pages_show_list", "pages_read_engagement", "pages_manage_posts"]

  let granted: string[] = []
  try {
    const query = new URLSearchParams({ access_token: accessToken })
    if (proof) query.set("appsecret_proof", proof)
    const json = await jsonOf<{ data?: Array<{ permission?: string; status?: string }> }>(
      await timedFetch(`https://graph.facebook.com/v19.0/me/permissions?${query.toString()}`)
    )
    granted = (json.data ?? [])
      .filter((p) => p.status === "granted" && p.permission)
      .map((p) => String(p.permission))
  } catch {
    /* fall through with nothing granted */
  }
  const missing = required.filter((p) => !granted.includes(p))

  console.warn("[social] connect: no pages returned by /me/accounts", {
    network,
    workspace_id: workspaceId,
    granted_permissions: granted,
    missing_permissions: missing,
  })

  if (missing.length > 0) {
    return (
      `Facebook did not grant the required permission(s): ${missing.join(", ")}. ` +
      "This usually means your Meta App does not have Advanced Access for them " +
      "(request it under App Review → Permissions and Features), your Facebook Login " +
      "for Business configuration is missing them, or they were unchecked during login. " +
      "Please reconnect and keep all requested permissions selected."
    )
  }

  return (
    "Facebook granted the permissions but returned no Pages. During login, on the " +
    '"What Pages do you want to use?" screen, make sure at least one Page is selected ' +
    '(use "Edit access" to pick Pages), and that your account has full admin access to it. ' +
    "If the problem persists, remove the app under Facebook Settings → Business integrations " +
    "and connect again."
  )
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
