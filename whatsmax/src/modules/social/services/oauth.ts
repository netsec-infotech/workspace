import crypto from "crypto"
import { resolveOAuthCredentials, type OAuthClientCredentials } from "./oauth-credentials"
import { resolveMeta } from "@/modules/integrations/credential-resolver"
import { timedFetch } from "./http"

/**
 * Centralized OAuth helper for all social networks — port of
 * app/Modules/Social/Services/OAuth/OAuthManager.php.
 *
 * State (CSRF token, and the PKCE verifier for X) is generated here and handed
 * back to the caller, which persists it in a signed httpOnly cookie (the
 * Next.js analogue of Laravel's session), then re-supplies it on callback.
 */

export interface OAuthState {
  network: string
  state: string
  verifier?: string
  workspaceId: number
}

export interface OAuthTokens {
  access_token: string | null
  refresh_token?: string | null
  expires_in?: number | null
  token_type?: string
}

export interface AuthUrlResult {
  url: string
  state: OAuthState
}

function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

async function requireCreds(network: string): Promise<OAuthClientCredentials> {
  const creds = await resolveOAuthCredentials(network)
  if (!creds) {
    throw new Error(`OAuth credentials for [${network}] are not configured or disabled.`)
  }
  return creds
}

// ── Auth URL builders ───────────────────────────────────────────────────────

export async function getAuthUrl(
  network: string,
  workspaceId: number,
  callbackUrl: string
): Promise<AuthUrlResult> {
  const creds = await requireCreds(network)
  const state = crypto.randomBytes(16).toString("hex")

  switch (network) {
    case "facebook":
    case "instagram": {
      const params: Record<string, string> = {
        client_id: creds.clientId,
        redirect_uri: callbackUrl,
        state,
        response_type: "code",
        // Re-prompt for permissions the user previously declined; without this
        // Facebook silently skips the consent screen on reconnect attempts.
        auth_type: "rerequest",
      }
      // Business-type Meta apps only support Facebook Login for Business: the
      // scope parameter is ignored and a Login Configuration (config_id) must be
      // sent instead — otherwise /me/accounts comes back empty. Classic scoped
      // login is the fallback for consumer-type apps (OAuthManager::facebookAuthUrl).
      const configId = (await resolveMeta())?.configIdSocial
      if (configId) {
        params.config_id = configId
      } else {
        params.scope =
          network === "instagram"
            ? "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management"
            : "pages_manage_posts,pages_read_engagement,pages_show_list,business_management"
      }
      const url =
        "https://www.facebook.com/v19.0/dialog/oauth?" + new URLSearchParams(params).toString()
      return { url, state: { network, state, workspaceId } }
    }
    case "linkedin": {
      const url =
        "https://www.linkedin.com/oauth/v2/authorization?" +
        new URLSearchParams({
          response_type: "code",
          client_id: creds.clientId,
          redirect_uri: callbackUrl,
          scope: "openid profile email w_member_social",
          state,
        }).toString()
      return { url, state: { network, state, workspaceId } }
    }
    case "twitter": {
      // OAuth 2.0 PKCE (S256)
      const verifier = crypto.randomBytes(32).toString("hex")
      const challenge = b64url(crypto.createHash("sha256").update(verifier).digest())
      const url =
        "https://twitter.com/i/oauth2/authorize?" +
        new URLSearchParams({
          response_type: "code",
          client_id: creds.clientId,
          redirect_uri: callbackUrl,
          scope: "tweet.read tweet.write users.read offline.access",
          state,
          code_challenge: challenge,
          code_challenge_method: "S256",
        }).toString()
      return { url, state: { network, state, verifier, workspaceId } }
    }
    case "youtube": {
      const url =
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id: creds.clientId,
          redirect_uri: callbackUrl,
          response_type: "code",
          scope:
            "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
          access_type: "offline",
          prompt: "consent",
          state,
        }).toString()
      return { url, state: { network, state, workspaceId } }
    }
    case "tiktok": {
      const url =
        "https://www.tiktok.com/v2/auth/authorize?" +
        new URLSearchParams({
          client_key: creds.clientId,
          redirect_uri: callbackUrl,
          response_type: "code",
          scope: "user.info.basic,video.publish",
          state,
        }).toString()
      return { url, state: { network, state, workspaceId } }
    }
    default:
      throw new Error(`Unsupported network: ${network}`)
  }
}

/**
 * appsecret_proof for server-side Graph API calls — required when the Meta App
 * has "Require App Secret" enabled, recommended by Meta otherwise
 * (OAuthManager::facebookAppSecretProof).
 */
export async function facebookAppSecretProof(accessToken: string): Promise<string | null> {
  const creds = await resolveOAuthCredentials("facebook")
  if (!creds?.clientSecret) return null
  return crypto.createHmac("sha256", creds.clientSecret).update(accessToken).digest("hex")
}

// ── Code exchange ─────────────────────────────────────────────────────────────

export async function exchangeCode(
  network: string,
  code: string,
  callbackUrl: string,
  storedState: OAuthState
): Promise<OAuthTokens> {
  const creds = await requireCreds(network)

  switch (network) {
    case "facebook":
    case "instagram":
      return facebookExchange(creds, code, callbackUrl)
    case "linkedin":
      return linkedinExchange(creds, code, callbackUrl)
    case "twitter":
      return twitterExchange(creds, code, callbackUrl, storedState.verifier ?? "")
    case "youtube":
      return googleExchange(creds, code, callbackUrl)
    case "tiktok":
      return tiktokExchange(creds, code, callbackUrl)
    default:
      throw new Error(`Unsupported network: ${network}`)
  }
}

async function facebookExchange(
  creds: OAuthClientCredentials,
  code: string,
  redirect: string
): Promise<OAuthTokens> {
  const url =
    "https://graph.facebook.com/v19.0/oauth/access_token?" +
    new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirect,
      code,
    }).toString()
  const res = await timedFetch(url)
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>

  // Exchange the short-lived token for a long-lived one where possible.
  let accessToken = (json.access_token as string | undefined) ?? null
  let expiresIn = (json.expires_in as number | undefined) ?? null
  if (accessToken) {
    const longUrl =
      "https://graph.facebook.com/v19.0/oauth/access_token?" +
      new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        fb_exchange_token: accessToken,
      }).toString()
    const longRes = await timedFetch(longUrl)
    const longJson = (await longRes.json().catch(() => ({}))) as Record<string, unknown>
    if (longJson.access_token) {
      accessToken = String(longJson.access_token)
      expiresIn = (longJson.expires_in as number | undefined) ?? expiresIn
    }
  }

  return {
    access_token: accessToken,
    expires_in: expiresIn,
    token_type: (json.token_type as string | undefined) ?? "bearer",
  }
}

async function linkedinExchange(
  creds: OAuthClientCredentials,
  code: string,
  redirect: string
): Promise<OAuthTokens> {
  const res = await timedFetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirect,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return {
    access_token: (json.access_token as string | undefined) ?? null,
    refresh_token: (json.refresh_token as string | undefined) ?? null,
    expires_in: (json.expires_in as number | undefined) ?? null,
  }
}

async function twitterExchange(
  creds: OAuthClientCredentials,
  code: string,
  redirect: string,
  verifier: string
): Promise<OAuthTokens> {
  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")
  const res = await timedFetch("https://api.twitter.com/2/oauth2/token", {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirect,
      code_verifier: verifier,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return {
    access_token: (json.access_token as string | undefined) ?? null,
    refresh_token: (json.refresh_token as string | undefined) ?? null,
    expires_in: (json.expires_in as number | undefined) ?? null,
  }
}

async function googleExchange(
  creds: OAuthClientCredentials,
  code: string,
  redirect: string
): Promise<OAuthTokens> {
  const res = await timedFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirect,
      grant_type: "authorization_code",
    }),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return {
    access_token: (json.access_token as string | undefined) ?? null,
    refresh_token: (json.refresh_token as string | undefined) ?? null,
    expires_in: (json.expires_in as number | undefined) ?? null,
  }
}

async function tiktokExchange(
  creds: OAuthClientCredentials,
  code: string,
  redirect: string
): Promise<OAuthTokens> {
  const res = await timedFetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: "authorization_code",
      auth_code: code,
      redirect_uri: redirect,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown> }
  const data = json.data ?? {}
  return {
    access_token: (data.access_token as string | undefined) ?? null,
    refresh_token: (data.refresh_token as string | undefined) ?? null,
    expires_in: (data.expires_in as number | undefined) ?? null,
  }
}

// ── Token refresh ─────────────────────────────────────────────────────────────

export async function refreshToken(
  network: string,
  refresh: string
): Promise<OAuthTokens> {
  const creds = await requireCreds(network)

  switch (network) {
    case "twitter": {
      const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")
      const res = await timedFetch("https://api.twitter.com/2/oauth2/token", {
        method: "POST",
        headers: {
          authorization: `Basic ${basic}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!json.access_token) throw new Error(`Twitter token refresh failed: ${JSON.stringify(json)}`)
      return {
        access_token: String(json.access_token),
        refresh_token: (json.refresh_token as string | undefined) ?? refresh,
        expires_in: (json.expires_in as number | undefined) ?? null,
      }
    }
    case "youtube": {
      const res = await timedFetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          grant_type: "refresh_token",
          refresh_token: refresh,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!json.access_token) throw new Error(`Google token refresh failed: ${JSON.stringify(json)}`)
      return {
        access_token: String(json.access_token),
        refresh_token: refresh,
        expires_in: (json.expires_in as number | undefined) ?? 3600,
      }
    }
    case "tiktok": {
      const res = await timedFetch("https://open.tiktokapis.com/v2/oauth/token/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_key: creds.clientId,
          client_secret: creds.clientSecret,
          grant_type: "refresh_token",
          refresh_token: refresh,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown> }
      const token = json.data?.access_token
      if (!token) throw new Error(`TikTok token refresh failed: ${JSON.stringify(json)}`)
      return {
        access_token: String(token),
        refresh_token: (json.data?.refresh_token as string | undefined) ?? refresh,
        expires_in: (json.data?.expires_in as number | undefined) ?? null,
      }
    }
    case "linkedin": {
      const res = await timedFetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refresh,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!json.access_token) throw new Error(`LinkedIn token refresh failed: ${JSON.stringify(json)}`)
      return {
        access_token: String(json.access_token),
        refresh_token: (json.refresh_token as string | undefined) ?? refresh,
        expires_in: (json.expires_in as number | undefined) ?? null,
      }
    }
    case "facebook":
    case "instagram":
      throw new Error("Facebook/Instagram tokens are long-lived; use token extension instead.")
    default:
      throw new Error(`Unsupported network for refresh: ${network}`)
  }
}
