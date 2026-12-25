import { HttpError } from "@/lib/api"
import { prisma } from "@/lib/db"
import { getDriver, type SocialDriver } from "./drivers"
import { jsonOf, timedFetch } from "./http"
import { refreshToken as oauthRefresh, type OAuthTokens } from "./oauth"
import { upsertConnectedAccount, type OAuthAccountData } from "./social-service"
import { decodeRefreshToken } from "./token"
import type { SOCIAL_NETWORKS } from "../schemas"

/**
 * Manually connect a social account with a token the user pastes from their
 * own developer app — port of SocialAccountController@manualConnect
 * (+ manualConnectMetaPage). The token is validated by fetching the account it
 * belongs to before anything is stored; failures surface as 422 with the
 * Laravel flash message.
 */

type Network = (typeof SOCIAL_NETWORKS)[number]

export interface ManualConnectInput {
  access_token: string
  refresh_token?: string | null
  /** Required for facebook / instagram. */
  page_id?: string | null
}

export interface ManualConnectResult {
  id: number
  network: string
  account_id: string
  name: string | null
  active: boolean
  message: string
}

export interface ManualConnectStore {
  /** Decrypted refresh token of an already-connected account, if any. */
  existingRefreshToken(workspaceId: number, network: string, accountId: string): Promise<string | null>
  upsert(
    workspaceId: number,
    data: OAuthAccountData
  ): Promise<{ id: number; network: string; account_id: string; name: string | null; active: boolean }>
}

export const prismaManualConnectStore: ManualConnectStore = {
  async existingRefreshToken(workspaceId, network, accountId) {
    const row = await prisma.socialMediaAccount.findFirst({
      where: { workspace_id: workspaceId, network: network as Network, account_id: accountId },
      select: { refresh_token: true },
    })
    return decodeRefreshToken(row?.refresh_token)
  },
  upsert: (workspaceId, data) => upsertConnectedAccount(workspaceId, data),
}

export interface ManualConnectDeps {
  store?: ManualConnectStore
  getDriver?: (network: string) => SocialDriver | null
  refresh?: (network: string, refreshToken: string) => Promise<OAuthTokens>
  now?: () => Date
}

const ucfirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function reject(message: string, field = "access_token"): never {
  throw new HttpError(422, message, { errors: { [field]: [message] } })
}

export async function manualConnect(
  workspaceId: number,
  network: Network,
  input: ManualConnectInput,
  deps: ManualConnectDeps = {}
): Promise<ManualConnectResult> {
  const store = deps.store ?? prismaManualConnectStore
  const driverFor = deps.getDriver ?? getDriver
  const refresh = deps.refresh ?? oauthRefresh
  const now = deps.now ?? (() => new Date())

  let token = input.access_token.trim()
  if (token === "") reject("The access token field is required.")

  if (network === "facebook" || network === "instagram") {
    const pageId = (input.page_id ?? "").trim()
    if (pageId === "") reject("The page id field is required.", "page_id")
    return manualConnectMetaPage(store, workspaceId, network, pageId, token)
  }

  let info = { account_id: "", name: "", picture_url: null as string | null }
  try {
    const driver = driverFor(network)
    if (driver) info = await driver.fetchAccountInfo(token)
  } catch (err) {
    console.warn("[social] manual connect: account info fetch threw", {
      network,
      workspace_id: workspaceId,
      error: err instanceof Error ? err.message : String(err),
    })
  }

  if (!info.account_id) {
    reject(
      `${ucfirst(network)} rejected the token — could not fetch your account. Check that the token is valid and has the required scopes.`
    )
  }

  // Keep a previously stored refresh token on re-connect when none is pasted.
  const pasted = (input.refresh_token ?? "").trim()
  let refreshTokenValue: string | null =
    pasted !== "" ? pasted : await store.existingRefreshToken(workspaceId, network, info.account_id)

  // With a refresh token, attempt an immediate refresh: success proves the
  // platform OAuth client can renew this token and yields the real expiry,
  // which the refresh task needs to keep the account alive (it only touches
  // rows with a non-null token_expires_at). On failure keep the pasted token
  // with no expiry so the task never wrongly deactivates it.
  let expiresAt: Date | null = null
  if (refreshTokenValue) {
    try {
      const refreshed = await refresh(network, refreshTokenValue)
      if (refreshed.access_token) {
        token = refreshed.access_token
        refreshTokenValue = refreshed.refresh_token ?? refreshTokenValue
        expiresAt =
          refreshed.expires_in != null
            ? new Date(now().getTime() + Number(refreshed.expires_in) * 1000)
            : null
      }
    } catch (err) {
      console.info(
        "[social] manual connect: immediate token refresh unavailable — storing pasted token without expiry",
        { network, workspace_id: workspaceId, error: err instanceof Error ? err.message : String(err) }
      )
    }
  }

  const account = await store.upsert(workspaceId, {
    network,
    account_id: info.account_id,
    name: info.name !== "" ? info.name : info.account_id,
    picture_url: info.picture_url ?? null,
    access_token: token,
    refresh_token: refreshTokenValue,
    token_expires_at: expiresAt,
  })

  return { ...pick(account), message: `${ucfirst(network)} account connected.` }
}

/**
 * Manual connect for Facebook / Instagram: the user provides a Page ID plus an
 * access token (page token, or a user/system token that can read the page).
 * Mirrors the per-page upsert the OAuth callback performs, for a single page.
 */
async function manualConnectMetaPage(
  store: ManualConnectStore,
  workspaceId: number,
  network: "facebook" | "instagram",
  pageId: string,
  token: string
): Promise<ManualConnectResult> {
  const fields =
    network === "instagram"
      ? "id,name,access_token,picture,instagram_business_account{id,name,username,profile_picture_url}"
      : "id,name,access_token,picture"

  let res: Record<string, unknown> = {}
  try {
    const http = await timedFetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(pageId)}?` +
        new URLSearchParams({ access_token: token, fields }).toString()
    )
    res = await jsonOf(http)
  } catch (err) {
    res = { error: { message: err instanceof Error ? err.message : String(err) } }
  }

  const graphError = res.error as { message?: string } | undefined
  if (graphError || !res.id) {
    console.warn("[social] manual connect: page fetch failed", {
      network,
      workspace_id: workspaceId,
      page_id: pageId,
      error: graphError?.message ?? null,
    })
    reject(
      `Could not fetch the Facebook Page: ${graphError?.message ?? "Unknown Graph API error."} Check the Page ID and that the token has the required permissions.`
    )
  }

  // Prefer the page's own token (returned when the pasted token can manage the
  // page) — publishing requires a Page token.
  const pageToken = typeof res.access_token === "string" && res.access_token ? res.access_token : token
  const picture = (res.picture as { data?: { url?: string } } | undefined)?.data?.url ?? null
  const pageName = typeof res.name === "string" && res.name ? res.name : pageId

  if (network === "instagram") {
    const ig = res.instagram_business_account as
      | { id?: string; name?: string; username?: string; profile_picture_url?: string }
      | undefined
    if (!ig?.id) {
      reject(
        "No Instagram Business account is linked to this Facebook Page. Link your Instagram professional account to the Page in Meta Business Suite → Linked Accounts, then try again.",
        "page_id"
      )
    }
    const igName = ig.username ? `@${ig.username}` : ig.name ?? pageName

    const account = await store.upsert(workspaceId, {
      network: "instagram",
      account_id: String(ig.id),
      name: igName,
      picture_url: ig.profile_picture_url ?? picture,
      access_token: pageToken,
      refresh_token: null,
      token_expires_at: null,
      meta: { page_id: String(res.id) },
    })
    return { ...pick(account), message: `Instagram account ${igName} connected.` }
  }

  const account = await store.upsert(workspaceId, {
    network: "facebook",
    account_id: String(res.id),
    name: pageName,
    picture_url: picture,
    access_token: pageToken,
    refresh_token: null,
    token_expires_at: null,
    meta: { page_id: String(res.id) },
  })
  return { ...pick(account), message: `Facebook Page ${pageName} connected.` }
}

function pick(a: { id: number; network: string; account_id: string; name: string | null; active: boolean }) {
  return { id: a.id, network: a.network, account_id: a.account_id, name: a.name, active: a.active }
}
