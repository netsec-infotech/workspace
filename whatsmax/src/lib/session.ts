import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { HttpError, unauthorized } from "@/lib/api"
import { isSessionRevoked } from "@/app/api/auth/session-registry"
import { mailConfigured } from "@/app/api/auth/verification"
import * as license from "@/modules/license/license-manager"

/** Raw Auth.js session. */
export async function getSession() {
  return auth()
}

// ---- Web (client/user) guard ----------------------------------------------

/**
 * The signed-in web user, or null. A JWT alone is not enough: the account must
 * still be active and the JWT's session id must not have been revoked
 * (profile → sessions), so deactivation and revocation take effect immediately
 * instead of at JWT expiry.
 */
export async function getCurrentUser() {
  const session = await auth()
  if (!session?.user || session.user.guard !== "web") return null
  const user = await prisma.user.findUnique({ where: { id: session.user.uid } })
  if (!user || user.status !== "active") return null
  if (await isSessionRevoked(user.id, session.user.sid, session.user.loginAt)) return null
  return user
}

/** Session id (jti) of the current request's JWT — identifies "this device". */
export async function getCurrentSessionId(): Promise<string | null> {
  const session = await auth()
  return session?.user?.sid ?? null
}

/**
 * Laravel's `verified` middleware (routes/client.php:28, bootstrap/app.php
 * `client-app` group). Enforced only while the app can actually send mail —
 * registration auto-verifies without SMTP for the same reason
 * (RegisteredUserController.php:73), otherwise nobody could ever get verified.
 */
export async function needsEmailVerification(user: {
  email_verified_at: Date | null
}): Promise<boolean> {
  if (user.email_verified_at) return false
  return mailConfigured()
}

interface RequireUserOptions {
  /** Let an unverified user through (verification + resend endpoints, sign-out helpers). */
  allowUnverified?: boolean
}

/**
 * For API route handlers — throws 401 if not an authenticated web user, 403
 * (`code: "email_unverified"`) if the address still has to be verified.
 */
export async function requireUser(options: RequireUserOptions = {}) {
  const user = await getCurrentUser()
  if (!user) throw unauthorized()
  if (!options.allowUnverified && (await needsEmailVerification(user))) {
    throw new HttpError(403, "Your email address is not verified.", {
      code: "email_unverified",
    })
  }
  return user
}

/**
 * For server components — redirects to /login if not authenticated and to the
 * verify-email notice if the address is unverified.
 */
export async function requireUserPage(options: RequireUserOptions = {}) {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  if (!options.allowUnverified && (await needsEmailVerification(user))) {
    redirect("/verify-email")
  }
  return user
}

// ---- Admin guard ----------------------------------------------------------

/** The signed-in admin, or null. Re-checks `status` so a deactivated admin loses access at once. */
export async function getCurrentAdmin() {
  const session = await auth()
  if (!session?.user || session.user.guard !== "admin") return null
  const admin = await prisma.adminUser.findUnique({ where: { id: session.user.uid } })
  if (!admin || admin.status !== "ACTIVE") return null
  return admin
}

/**
 * Laravel's `EnsureLicensed` middleware, which wraps the whole admin group
 * (bootstrap/app.php). No-op unless licensing is configured; the verdict is
 * cached inside the license manager, so this costs no network round-trip once a
 * license is confirmed. `api` → 403 JSON, `page` → the guest /license
 * re-activation page.
 */
export async function ensureLicensed(mode: "api" | "page" = "api"): Promise<void> {
  if (!license.enabled()) return
  const status = await license.verify()
  if (status.ok) return
  if (mode === "page") redirect("/license")
  throw new HttpError(403, "A valid license is required.", { code: "license_required" })
}

/** For API route handlers — throws 401 if not an authenticated admin, 403 if unlicensed. */
export async function requireAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) throw unauthorized()
  await ensureLicensed("api")
  return admin
}

/** For server components — redirects to /login if not authenticated, /license if unlicensed. */
export async function requireAdminPage() {
  const admin = await getCurrentAdmin()
  if (!admin) redirect("/login")
  await ensureLicensed("page")
  return admin
}
