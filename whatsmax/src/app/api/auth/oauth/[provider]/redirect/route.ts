import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { randomToken } from "@/lib/crypto"
import { env } from "@/lib/env"
import {
  isAllowedProvider,
  getProviderConfig,
  authorizationUrl,
} from "@/app/api/auth/oauth/providers"

/**
 * Kick off the OAuth authorization-code flow (mirrors SocialLoginController::redirect).
 * Stores an anti-CSRF `state` in an httpOnly cookie and 302s to the provider.
 */

type Ctx = { params: Promise<{ provider: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const { provider } = await ctx.params
  if (!isAllowedProvider(provider)) {
    return NextResponse.redirect(`${env.appUrl}/login?error=unsupported_provider`)
  }

  const config = await getProviderConfig(provider)
  if (!config) {
    return NextResponse.redirect(`${env.appUrl}/login?error=provider_not_configured`)
  }

  const state = randomToken(16)
  const cookieStore = await cookies()
  cookieStore.set(`oauth_state_${provider}`, state, {
    httpOnly: true,
    secure: env.appEnv !== "development",
    sameSite: "lax",
    path: "/",
    maxAge: 600, // 10 minutes
  })

  return NextResponse.redirect(authorizationUrl(provider, config, state))
}
