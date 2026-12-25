import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { finalizeSocialLogin, RegistrationDisabledError } from "@/app/api/auth/oauth/finalize"

/**
 * Firebase / Google Identity Platform login (mirrors FirebaseLoginController).
 *
 * The client obtains a Firebase ID token via the Firebase JS SDK and posts it
 * here. We verify it against Google's tokeninfo endpoint (audience/issuer must
 * match the configured project), provision/link the user, then return a
 * one-time magic-link `token` the client exchanges for a NextAuth session via
 * signIn("web", { token }).
 */

const schema = z.object({ id_token: z.string().min(1) })

async function setting(key: string): Promise<string | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key } })
  return row?.value?.trim() || null
}

interface TokenInfo {
  sub?: string
  email?: string
  name?: string
  picture?: string
  aud?: string
  iss?: string
}

async function verifyIdToken(idToken: string, projectId: string): Promise<TokenInfo | null> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { signal: AbortSignal.timeout(10_000) }
    )
    if (!res.ok) return null
    const data = (await res.json()) as TokenInfo
    const aud = data.aud ?? ""
    const iss = data.iss ?? ""
    const validAudience = aud === projectId || aud.includes(projectId)
    const validIssuer = [
      `https://securetoken.google.com/${projectId}`,
      "https://accounts.google.com",
    ].includes(iss)
    if (!validAudience && !validIssuer) return null
    return data
  } catch {
    return null
  }
}

export const POST = handler(async (req) => {
  if ((await setting("firebase_enabled")) !== "true") {
    return fail("Firebase login is not enabled.", 403)
  }

  const { id_token } = await parseBody(req, schema)

  const projectId = await setting("firebase_project_id")
  if (!projectId) return fail("Firebase project is not configured.", 500)

  const info = await verifyIdToken(id_token, projectId)
  if (!info) return fail("Invalid or expired token.", 422)

  const email = info.email ?? null
  const uid = info.sub ?? null
  if (!email || !uid) return fail("Could not retrieve email from token.", 422)

  try {
    const token = await finalizeSocialLogin({
      provider: "firebase",
      providerId: uid,
      email,
      name: info.name ?? email,
      avatar: info.picture ?? null,
    })
    return ok({ token })
  } catch (err) {
    if (err instanceof RegistrationDisabledError) return fail(err.message, 403)
    console.error("[auth] firebase login failed:", err)
    return fail("Login failed. Please try again.", 500)
  }
})
