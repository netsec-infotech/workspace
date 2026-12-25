import { cookies } from "next/headers"
import { decryptJson, encryptJson } from "@/lib/crypto"

/**
 * Admin → client impersonation marker.
 *
 * Laravel keeps `impersonator_admin_id / impersonating / impersonated_client_id`
 * in the session next to BOTH guards (ClientController@impersonate). Auth.js has
 * a single JWT, so signing in as the client replaces the admin's session. The
 * marker lives in its own encrypted, httpOnly cookie instead and is what lets
 * `POST /api/admin/impersonation/stop` hand the admin their session back.
 *
 * The marker is only honoured for the web session it was minted for: same user
 * id, and a login time inside the hand-off window of the one-time token. A
 * later, ordinary login by that user on the same browser can never be turned
 * into an admin session.
 */

export const IMPERSONATION_COOKIE = "wm_impersonation"
/** One-time login token lifetime (both directions). */
export const IMPERSONATION_TOKEN_TTL_MS = 2 * 60 * 1000
/** Marker lifetime — an abandoned impersonation cannot be resumed after this. */
export const IMPERSONATION_MAX_AGE_SEC = 12 * 60 * 60
/** `magic_links.email` value of an admin return token (never a real address). */
export const ADMIN_RETURN_PREFIX = "impersonation-return:admin:"

export interface ImpersonationMarker {
  admin_id: number
  admin_name: string
  client_id: number
  client_name: string
  user_id: number
  /** ms epoch the marker was issued. */
  at: number
}

export function encodeImpersonation(marker: ImpersonationMarker): string {
  return encryptJson(marker)
}

export function decodeImpersonation(value: string | undefined | null): ImpersonationMarker | null {
  if (!value) return null
  try {
    const m = decryptJson<Partial<ImpersonationMarker>>(value)
    if (!m || typeof m.admin_id !== "number" || typeof m.user_id !== "number" || typeof m.at !== "number") return null
    if (Date.now() - m.at > IMPERSONATION_MAX_AGE_SEC * 1000) return null
    return m as ImpersonationMarker
  } catch {
    return null
  }
}

/** Does this marker belong to the given web session? */
export function markerMatchesSession(
  marker: ImpersonationMarker | null,
  session: { uid: number; loginAt?: number | null }
): marker is ImpersonationMarker {
  if (!marker || marker.user_id !== session.uid) return false
  const loginAt = Number(session.loginAt ?? 0)
  // The session must have been created by the marker's one-time token: shortly
  // after the marker was issued (5 s of clock slack) and before the token expired.
  return loginAt >= marker.at - 5_000 && loginAt <= marker.at + IMPERSONATION_TOKEN_TTL_MS + 5_000
}

export async function readImpersonationCookie(): Promise<ImpersonationMarker | null> {
  const jar = await cookies()
  return decodeImpersonation(jar.get(IMPERSONATION_COOKIE)?.value)
}

export const impersonationCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: (process.env.APP_URL || "").startsWith("https://"),
  path: "/",
  maxAge: IMPERSONATION_MAX_AGE_SEC,
}
