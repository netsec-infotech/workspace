import { prisma } from "@/lib/db"
import { env } from "@/lib/env"

/**
 * Minimal OAuth2 client for the three social-login providers supported by the
 * Laravel app's SocialLoginController (google / github / microsoft). Laravel
 * used Socialite; here we implement the authorization-code flow directly.
 *
 * Credentials resolve from `system_settings` first (admin UI), then env vars —
 * the same precedence the rest of the port uses for runtime-configurable keys.
 */

export const ALLOWED_PROVIDERS = ["google", "github", "microsoft"] as const
export type OAuthProvider = (typeof ALLOWED_PROVIDERS)[number]

export function isAllowedProvider(p: string): p is OAuthProvider {
  return (ALLOWED_PROVIDERS as readonly string[]).includes(p)
}

export interface ProviderConfig {
  clientId: string
  clientSecret: string
  tenant?: string
}

export interface NormalizedUser {
  id: string
  email: string | null
  name: string | null
  avatar: string | null
}

async function setting(key: string): Promise<string | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key } })
  return row?.value?.trim() || null
}

export async function getProviderConfig(provider: OAuthProvider): Promise<ProviderConfig | null> {
  const idKey = `${provider}_client_id`
  const secretKey = `${provider}_client_secret`
  const clientId = (await setting(idKey)) || process.env[`${provider.toUpperCase()}_CLIENT_ID`] || ""
  const clientSecret =
    (await setting(secretKey)) || process.env[`${provider.toUpperCase()}_CLIENT_SECRET`] || ""
  if (!clientId || !clientSecret) return null

  const config: ProviderConfig = { clientId, clientSecret }
  if (provider === "microsoft") {
    config.tenant =
      (await setting("microsoft_tenant_id")) || process.env.MICROSOFT_TENANT_ID || "common"
  }
  return config
}

/** Which providers have credentials configured (for rendering login buttons). */
export async function enabledProviders(): Promise<OAuthProvider[]> {
  const results = await Promise.all(
    ALLOWED_PROVIDERS.map(async (p) => ((await getProviderConfig(p)) ? p : null))
  )
  return results.filter((p): p is OAuthProvider => p !== null)
}

export function callbackUrl(provider: OAuthProvider): string {
  return `${env.appUrl}/api/auth/oauth/${provider}/callback`
}

/** Build the provider's authorization endpoint URL. */
export function authorizationUrl(
  provider: OAuthProvider,
  config: ProviderConfig,
  state: string
): string {
  const redirectUri = callbackUrl(provider)
  const common = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    state,
  })

  switch (provider) {
    case "google":
      common.set("scope", "openid email profile")
      common.set("access_type", "offline")
      common.set("prompt", "select_account")
      return `https://accounts.google.com/o/oauth2/v2/auth?${common.toString()}`
    case "github":
      common.set("scope", "read:user user:email")
      common.set("allow_signup", "true")
      return `https://github.com/login/oauth/authorize?${common.toString()}`
    case "microsoft":
      common.set("scope", "openid email profile User.Read")
      common.set("response_mode", "query")
      return `https://login.microsoftonline.com/${config.tenant || "common"}/oauth2/v2.0/authorize?${common.toString()}`
  }
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
}

/** Exchange an authorization code for tokens. */
export async function exchangeCode(
  provider: OAuthProvider,
  config: ProviderConfig,
  code: string
): Promise<TokenResponse> {
  const redirectUri = callbackUrl(provider)
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  })

  let url: string
  switch (provider) {
    case "google":
      url = "https://oauth2.googleapis.com/token"
      break
    case "github":
      url = "https://github.com/login/oauth/access_token"
      break
    case "microsoft":
      url = `https://login.microsoftonline.com/${config.tenant || "common"}/oauth2/v2.0/token`
      break
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
  })
  if (!res.ok) throw new Error(`Token exchange failed (${provider}): ${res.status}`)
  return (await res.json()) as TokenResponse
}

/** Fetch + normalize the provider's user profile. */
export async function fetchUser(
  provider: OAuthProvider,
  accessToken: string
): Promise<NormalizedUser> {
  switch (provider) {
    case "google": {
      const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error(`Google userinfo failed: ${res.status}`)
      const u = (await res.json()) as {
        sub: string
        email?: string
        name?: string
        picture?: string
      }
      return { id: u.sub, email: u.email ?? null, name: u.name ?? null, avatar: u.picture ?? null }
    }
    case "github": {
      const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json" }
      const res = await fetch("https://api.github.com/user", { headers })
      if (!res.ok) throw new Error(`GitHub user failed: ${res.status}`)
      const u = (await res.json()) as {
        id: number
        email?: string | null
        name?: string | null
        login?: string
        avatar_url?: string
      }
      let email = u.email ?? null
      if (!email) {
        // Primary email is often private; fetch the verified primary explicitly.
        const eres = await fetch("https://api.github.com/user/emails", { headers })
        if (eres.ok) {
          const emails = (await eres.json()) as {
            email: string
            primary: boolean
            verified: boolean
          }[]
          email =
            emails.find((e) => e.primary && e.verified)?.email ||
            emails.find((e) => e.verified)?.email ||
            null
        }
      }
      return {
        id: String(u.id),
        email,
        name: u.name || u.login || null,
        avatar: u.avatar_url ?? null,
      }
    }
    case "microsoft": {
      const res = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error(`Microsoft Graph failed: ${res.status}`)
      const u = (await res.json()) as {
        id: string
        mail?: string | null
        userPrincipalName?: string
        displayName?: string
      }
      return {
        id: u.id,
        email: u.mail || u.userPrincipalName || null,
        name: u.displayName ?? null,
        avatar: null,
      }
    }
  }
}
