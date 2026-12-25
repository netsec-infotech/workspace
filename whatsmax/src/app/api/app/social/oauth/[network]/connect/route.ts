import { NextResponse } from "next/server"
import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { env } from "@/lib/env"
import { encryptJson } from "@/lib/crypto"
import { getAuthUrl } from "@/modules/social/services/oauth"
import { SOCIAL_NETWORKS } from "@/modules/social/schemas"

type Ctx = { params: Promise<{ network: string }> }

const ACCOUNTS_URL = "/app/social/accounts"
const STATE_COOKIE = "social_oauth_state"

/**
 * Begin the OAuth flow for a network — port of SocialAccountController@connect.
 * Persists the CSRF state (and PKCE verifier for X) in a short-lived httpOnly
 * cookie, then redirects the browser to the provider's consent screen.
 */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { network } = await ctx.params

  if (!(SOCIAL_NETWORKS as readonly string[]).includes(network)) {
    return NextResponse.redirect(
      `${env.appUrl}${ACCOUNTS_URL}?error=${encodeURIComponent("Unsupported network.")}`
    )
  }

  const callbackUrl = `${env.appUrl}/api/app/social/oauth/${network}/callback`

  try {
    const { url, state } = await getAuthUrl(network, workspaceId, callbackUrl)
    const res = NextResponse.redirect(url)
    res.cookies.set(STATE_COOKIE, encryptJson(state), {
      httpOnly: true,
      secure: env.appUrl.startsWith("https"),
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    })
    return res
  } catch {
    return NextResponse.redirect(
      `${env.appUrl}${ACCOUNTS_URL}?error=${encodeURIComponent(
        `OAuth for ${network} is not configured. Please contact your administrator.`
      )}`
    )
  }
})
