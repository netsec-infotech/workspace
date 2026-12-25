import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { authConfig } from "@/lib/auth.config"
import { prisma } from "@/lib/db"
import { canAccessWorkspace } from "@/lib/workspace-access"
import { verifyTwoFactorChallenge } from "@/app/api/auth/two-factor"
import { recordLogin } from "@/app/api/auth/session-registry"
import { ADMIN_RETURN_PREFIX } from "@/lib/impersonation"
import {
  LIMITS,
  clearLimit,
  hitLimit,
  limiterKey,
  loginThrottleKey,
  tooManyAttempts,
} from "@/lib/rate-limit"

interface RequestMeta {
  ua: string | null
  ip: string | null
  url: string | null
}

/** Extract best-effort device metadata from the sign-in request. */
function requestMeta(req: unknown): RequestMeta {
  try {
    const r = req as { headers?: Headers; url?: string } | undefined
    const headers = r?.headers
    if (headers && typeof headers.get === "function") {
      const ip =
        headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        headers.get("x-real-ip") ||
        null
      return { ua: headers.get("user-agent"), ip, url: typeof r?.url === "string" ? r.url : null }
    }
  } catch {
    /* ignore */
  }
  return { ua: null, ip: null, url: null }
}

/**
 * Login lockout — surfaced to the form as `code: "throttled-{seconds}"`
 * (LoginRequest::ensureIsNotRateLimited → trans('auth.throttle')).
 */
class ThrottledSignin extends CredentialsSignin {
  constructor(seconds: number) {
    super("Too many login attempts.")
    this.code = `throttled-${seconds}`
  }
}

/** Correct admin password on a deactivated account (attemptAdmin: "Your account is inactive."). */
class InactiveSignin extends CredentialsSignin {
  code = "inactive"
}

/**
 * A one-time login token belongs to a 2FA-enabled account and no code came with
 * it. The client prompts for the code and retries with `{ token, code }`; the
 * token is still unused at this point.
 */
export class TwoFactorRequiredSignin extends CredentialsSignin {
  code = "two-factor-required"
}

/**
 * Magic-link purposes where the token *is* the user's proof of identity, so a
 * confirmed second factor still applies. Impersonation tokens are deliberately
 * absent: the admin behind them already passed their own login and 2FA.
 */
const USER_ASSERTED_PURPOSES = new Set(["magic_link", "oauth", "invitation"])

/** Throw when the email|ip pair is locked out. */
async function ensureNotLockedOut(key: string): Promise<void> {
  const state = await tooManyAttempts(key, LIMITS.login.max)
  if (state.limited) throw new ThrottledSignin(state.retryAfter)
}

/** Account-wide lockout: survives an attacker rotating source addresses. */
async function ensureAccountNotLockedOut(email: string, guard: "web" | "admin"): Promise<void> {
  const state = await tooManyAttempts(accountThrottleKey(email, guard), LIMITS.loginAccount.max)
  if (state.limited) throw new ThrottledSignin(state.retryAfter)
}

function accountThrottleKey(email: string, guard: "web" | "admin"): string {
  return limiterKey("login-account", email, guard)
}

/**
 * Count a failed attempt (RateLimiter::hit) and fail the sign-in. Both the
 * email|ip window and the account-wide window are incremented.
 */
async function failedAttempt(key: string, account?: { email: string; guard: "web" | "admin" }): Promise<null> {
  await hitLimit(key, LIMITS.login.max, LIMITS.login.windowSec)
  if (account) {
    await hitLimit(
      accountThrottleKey(account.email, account.guard),
      LIMITS.loginAccount.max,
      LIMITS.loginAccount.windowSec
    )
  }
  return null
}

/** Port of App\Listeners\LogSuccessfulLogin — feeds the client/admin audit log. */
async function logSuccessfulLogin(
  guard: "web" | "admin",
  account: { id: number; client_id?: number | null },
  meta: RequestMeta
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actor_admin_id: guard === "admin" ? account.id : null,
        user_id: guard === "admin" ? null : account.id,
        client_id: guard === "admin" ? null : (account.client_id ?? null),
        action: "auth.login",
        new_values: { guard },
        ip: meta.ip?.slice(0, 45) ?? null,
        user_agent: meta.ua,
        url: meta.url?.slice(0, 512) ?? null,
      },
    })
  } catch (err) {
    console.error("[auth] failed to write auth.login audit row:", err)
  }
}

function isRemember(value: unknown): boolean {
  return value === true || value === "true" || value === "1" || value === "on"
}

type AdminRow = { id: number; email: string; name: string; password: string; status: string }

/** Session payload for a signed-in admin (shared by the unified and admin-only providers). */
async function adminSession(admin: AdminRow, meta: RequestMeta, remember: boolean) {
  await logSuccessfulLogin("admin", admin, meta)
  return {
    id: `admin:${admin.id}`,
    email: admin.email,
    name: admin.name,
    guard: "admin" as const,
    uid: admin.id,
    workspaceId: null,
    clientId: null,
    role: "admin",
    sid: null,
    remember,
  }
}

/**
 * Full auth instance (Node runtime). Two Credentials providers implement the
 * dual-guard model from the Laravel app: `web` (User, and — because /login is the
 * unified sign-in page — AdminUser too) and `admin` (AdminUser only).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // `update({ workspaceId })` carries a client-supplied id. The edge-safe base
    // callback cannot reach Prisma, so membership is verified here (Node runtime,
    // where session updates are handled) — WorkspaceController::switch authorizes
    // 'view' before writing the session in the Laravel app.
    async jwt(params) {
      const { token, trigger, session } = params
      if (trigger === "update" && session && typeof session === "object") {
        const requested = (session as { workspaceId?: unknown }).workspaceId
        if (requested !== undefined) {
          const allowed =
            token.guard === "web" &&
            typeof requested === "number" &&
            (await canAccessWorkspace(Number(token.uid), requested))
          if (!allowed) return token
        }
      }
      return authConfig.callbacks!.jwt!(params)
    },
  },
  providers: [
    Credentials({
      id: "web",
      name: "Account",
      credentials: { email: {}, password: {}, token: {}, code: {}, remember: {} },
      async authorize(creds, req) {
        const meta = requestMeta(req)

        // One-time token path (admin impersonation / magic link / OAuth finalize).
        // MagicLinkController::verify signs in with remember = true.
        const token = String(creds?.token || "")
        if (token) {
          const link = await prisma.magicLink.findUnique({ where: { token } })
          if (!link || link.used_at || link.expires_at < new Date()) return null
          const target = await prisma.user.findUnique({ where: { email: link.email } })
          if (!target || target.status !== "active") return null

          // A token that proves the user's own identity (emailed link, social
          // sign-in, invitation) must still clear the second factor — otherwise
          // anyone who can read the inbox, or any social account linked to the
          // address, walks straight past 2FA. Impersonation tokens are minted
          // for an admin who already authenticated, so they do not ask the
          // client for a TOTP.
          if (USER_ASSERTED_PURPOSES.has(link.purpose) && target.two_factor_confirmed_at) {
            const code = String(creds?.code || "")
            // Nothing is consumed on a missing/failed second factor: the link
            // must survive so the user can retry with a code.
            if (!code) throw new TwoFactorRequiredSignin()
            const throttleKey = loginThrottleKey(target.email, meta.ip ?? "unknown")
            await ensureNotLockedOut(throttleKey)
            const passed = await verifyTwoFactorChallenge(target, code)
            if (!passed) return failedAttempt(throttleKey)
            await clearLimit(throttleKey)
          }

          // Single-use, atomically: two tabs (or two racing requests) both pass
          // the check above, so the guard has to live in the UPDATE itself.
          // Exactly one caller sees count === 1; the loser gets nothing.
          const consumed = await prisma.magicLink.updateMany({
            where: { token, used_at: null, expires_at: { gt: new Date() } },
            data: { used_at: new Date() },
          })
          if (consumed.count !== 1) return null

          const sid = await recordLogin(target.id, meta)
          await logSuccessfulLogin("web", target, meta)
          return {
            id: `web:${target.id}`,
            email: target.email,
            name: target.name,
            guard: "web" as const,
            uid: target.id,
            workspaceId: target.workspace_id ?? null,
            clientId: target.client_id ?? null,
            role: target.role,
            sid,
            remember: true,
          }
        }

        const email = String(creds?.email || "").toLowerCase().trim()
        const password = String(creds?.password || "")
        if (!email || !password) return null
        const remember = isRemember(creds?.remember)

        // Lockout: 5 failed attempts per email|ip (LoginRequest.php:60-84).
        const throttleKey = loginThrottleKey(email, meta.ip ?? "unknown")
        await ensureNotLockedOut(throttleKey)
        await ensureAccountNotLockedOut(email, "web")

        // Unified sign-in (AuthenticatedSessionController::store): try the admin
        // guard first — when the same email exists in both tables, admin wins. A
        // non-matching admin simply falls through to the client guard.
        const admin = await prisma.adminUser.findUnique({ where: { email } })
        if (admin && (await bcrypt.compare(password, admin.password))) {
          if (admin.status !== "ACTIVE") throw new InactiveSignin()
          await clearLimit(throttleKey)
          await clearLimit(accountThrottleKey(email, "web"))
          return adminSession(admin, meta, remember)
        }

        const account = { email, guard: "web" as const }
        const user = await prisma.user.findUnique({ where: { email } })
        if (!user || user.status !== "active") return failedAttempt(throttleKey, account)
        const valid = await bcrypt.compare(password, user.password)
        if (!valid) return failedAttempt(throttleKey, account)

        // Two-factor enforcement — mirrors TwoFactorController challenge/verify.
        // A confirmed 2FA user must supply a valid TOTP or recovery code. Wrong
        // codes count toward the lockout so the second factor cannot be brute-forced.
        if (user.two_factor_confirmed_at) {
          const code = String(creds?.code || "")
          if (!code) return null
          const passed = await verifyTwoFactorChallenge(user, code)
          if (!passed) return failedAttempt(throttleKey, account)
        }

        await clearLimit(throttleKey)
        await clearLimit(accountThrottleKey(email, "web"))
        const sid = await recordLogin(user.id, meta)
        await logSuccessfulLogin("web", user, meta)
        return {
          id: `web:${user.id}`,
          email: user.email,
          name: user.name,
          guard: "web" as const,
          uid: user.id,
          workspaceId: user.workspace_id ?? null,
          clientId: user.client_id ?? null,
          role: user.role,
          sid,
          remember,
        }
      },
    }),
    Credentials({
      id: "admin",
      name: "Admin",
      credentials: { email: {}, password: {}, remember: {}, token: {} },
      async authorize(creds, req) {
        const meta = requestMeta(req)

        // "Return to admin" after impersonation (ImpersonationController@stop):
        // a one-time token minted by POST /api/admin/impersonation/stop. Its
        // magic_links.email is `impersonation-return:admin:{id}` — never a real
        // address, so the web provider's token path can not consume it.
        const returnToken = String(creds?.token || "")
        if (returnToken) {
          const link = await prisma.magicLink.findUnique({ where: { token: returnToken } })
          if (!link || link.used_at || link.expires_at < new Date()) return null
          if (!link.email.startsWith(ADMIN_RETURN_PREFIX)) return null
          const adminId = Number(link.email.slice(ADMIN_RETURN_PREFIX.length))
          if (!Number.isInteger(adminId)) return null
          const returning = await prisma.adminUser.findUnique({ where: { id: adminId } })
          if (!returning || returning.status !== "ACTIVE") return null
          await prisma.magicLink.update({ where: { token: returnToken }, data: { used_at: new Date() } })
          return adminSession(returning, meta, false)
        }

        const email = String(creds?.email || "").toLowerCase().trim()
        const password = String(creds?.password || "")
        if (!email || !password) return null

        // AdminLoginRequest: same 5-attempt lockout, keyed email|ip|admin.
        const throttleKey = loginThrottleKey(email, meta.ip ?? "unknown", "admin")
        await ensureNotLockedOut(throttleKey)
        await ensureAccountNotLockedOut(email, "admin")

        const adminAccount = { email, guard: "admin" as const }
        const admin = await prisma.adminUser.findUnique({ where: { email } })
        if (!admin) return failedAttempt(throttleKey, adminAccount)
        const valid = await bcrypt.compare(password, admin.password)
        if (!valid) return failedAttempt(throttleKey, adminAccount)
        if (admin.status !== "ACTIVE") throw new InactiveSignin()

        await clearLimit(throttleKey)
        await clearLimit(accountThrottleKey(email, "admin"))
        return adminSession(admin, meta, isRemember(creds?.remember))
      },
    }),
  ],
})
