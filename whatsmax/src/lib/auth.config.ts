import type { NextAuthConfig } from "next-auth"

/**
 * Edge-safe base auth config (NO Prisma / node-only imports).
 * Used by middleware to READ the session from the JWT. The Prisma-backed
 * Credentials providers are added in src/lib/auth.ts (Node runtime only).
 */
/**
 * Lifetime of a sign-in made WITHOUT "remember me". Laravel's equivalent is the
 * session lifetime; a stateless JWT cannot slide on idle, so this is an absolute
 * cap. Remembered sign-ins last the full 30-day `maxAge` below.
 */
const SHORT_SESSION_MS =
  Math.max(5, Number(process.env.SESSION_LIFETIME_MINUTES || 720)) * 60 * 1000

export const authConfig: NextAuthConfig = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      if (user) {
        const u = user as {
          guard?: "web" | "admin"
          uid?: number
          workspaceId?: number | null
          clientId?: number | null
          role?: string | null
          sid?: string | null
          remember?: boolean
        }
        token.guard = u.guard ?? "web"
        token.uid = u.uid ?? 0
        token.workspaceId = u.workspaceId ?? null
        token.clientId = u.clientId ?? null
        token.role = u.role ?? null
        // Session id (jti equivalent) — lets a single JWT be revoked server-side.
        token.sid = u.sid ?? null
        token.loginAt = Date.now()
        token.remember = u.remember !== false
      }
      // Remember-me (LoginRequest: `Auth::attempt(..., $request->boolean('remember'))`).
      // Without it the session is short-lived instead of the 30-day cookie maxAge.
      if (
        token.remember === false &&
        typeof token.loginAt === "number" &&
        Date.now() - token.loginAt > SHORT_SESSION_MS
      ) {
        return null
      }
      // Workspace switching via `update({ workspaceId })`.
      if (trigger === "update" && session && typeof session === "object") {
        const s = session as { workspaceId?: number }
        if (typeof s.workspaceId === "number") token.workspaceId = s.workspaceId
      }
      return token
    },
    session({ session, token }) {
      if (session.user) {
        session.user.guard = (token.guard as "web" | "admin") ?? "web"
        session.user.uid = (token.uid as number) ?? 0
        session.user.workspaceId = (token.workspaceId as number | null) ?? null
        session.user.clientId = (token.clientId as number | null) ?? null
        session.user.role = (token.role as string | null) ?? null
        session.user.sid = (token.sid as string | null) ?? null
        session.user.loginAt = (token.loginAt as number | undefined) ?? 0
      }
      return session
    },
  },
}
