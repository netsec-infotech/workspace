import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { env } from "@/lib/env"
import { timingSafeEqual } from "@/lib/crypto"
import {
  isAllowedProvider,
  getProviderConfig,
  exchangeCode,
  fetchUser,
} from "@/app/api/auth/oauth/providers"
import { finalizeSocialLogin, RegistrationDisabledError } from "@/app/api/auth/oauth/finalize"

/**
 * Handle the OAuth provider callback (mirrors SocialLoginController::callback).
 * On success we mint a one-time magic-link token and bounce to /login?oauth=…,
 * where the client exchanges it for a NextAuth session.
 */

type Ctx = { params: Promise<{ provider: string }> }

function loginError(reason: string): NextResponse {
  return NextResponse.redirect(`${env.appUrl}/login?error=${encodeURIComponent(reason)}`)
}

export async function GET(req: Request, ctx: Ctx) {
  const { provider } = await ctx.params
  if (!isAllowedProvider(provider)) return loginError("unsupported_provider")

  const url = new URL(req.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  if (url.searchParams.get("error") || !code) return loginError("social_login_failed")

  const cookieStore = await cookies()
  const cookieName = `oauth_state_${provider}`
  const expectedState = cookieStore.get(cookieName)?.value
  cookieStore.delete(cookieName)
  if (!expectedState || !state || !timingSafeEqual(state, expectedState)) {
    return loginError("invalid_state")
  }

  const config = await getProviderConfig(provider)
  if (!config) return loginError("provider_not_configured")

  try {
    const tokens = await exchangeCode(provider, config, code)
    if (!tokens.access_token) return loginError("social_login_failed")

    const profile = await fetchUser(provider, tokens.access_token)
    if (!profile.email) return loginError("no_email_from_provider")

    const magicToken = await finalizeSocialLogin({
      provider,
      providerId: profile.id,
      email: profile.email,
      name: profile.name,
      avatar: profile.avatar,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    })

    return NextResponse.redirect(`${env.appUrl}/login?oauth=${encodeURIComponent(magicToken)}`)
  } catch (err) {
    if (err instanceof RegistrationDisabledError) return loginError("registration_disabled")
    console.error(`[oauth:${provider}] callback failed:`, err)
    return loginError("social_login_failed")
  }
}
