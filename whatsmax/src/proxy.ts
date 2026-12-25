import NextAuth from "next-auth"
import { NextResponse, type NextRequest } from "next/server"
import { authConfig } from "@/lib/auth.config"
import { isDemoAllowedWrite } from "@/lib/demo"

// Edge-safe auth (reads JWT only — no Prisma).
const { auth } = NextAuth(authConfig)

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"])

/** Per-request response headers — RequestIdMiddleware + the dynamic half of SecureHeaders. */
function finish(req: NextRequest, res: NextResponse, authenticated: boolean): NextResponse {
  res.headers.set("X-Request-Id", req.headers.get("x-request-id") || crypto.randomUUID())
  // Never let the browser cache authenticated pages: without `no-store` the back
  // button after sign-out restores a bfcache copy of the dashboard.
  if (authenticated) {
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
    res.headers.set("Pragma", "no-cache")
    res.headers.set("Expires", "0")
  }
  return res
}

export default auth(async (req) => {
  const { nextUrl } = req
  const path = nextUrl.pathname
  const session = req.auth
  const guard = session?.user?.guard
  const authenticated = Boolean(session?.user)

  // ---- Demo mode: block writes on app/admin APIs ----
  // /api/v1 is outside this proxy's matcher (see config below), so the
  // public REST API blocks its own writes with guardDemo() in each route.
  // Inbound webhooks stay open on purpose, so a demo deployment with a live
  // channel still receives messages.
  if (
    process.env.APP_DEMO_MODE === "true" &&
    MUTATING.has(req.method) &&
    (path.startsWith("/api/app") || path.startsWith("/api/admin")) &&
    !isDemoAllowedWrite(path)
  ) {
    // `code` is the stable marker the front-end keys on (EnsureNotDemoMode.php:66-69).
    return finish(
      req,
      NextResponse.json(
        { message: "This action is disabled in demo mode.", code: "demo_mode" },
        { status: 403 }
      ),
      authenticated
    )
  }

  // ---- Admin area ----
  // /login is the single sign-in page for both guards, so the old admin-only
  // form is a permanent redirect (AuthenticatedSessionController::store routes
  // admin credentials to the panel by itself).
  if (path === "/admin/login") {
    const url = new URL("/login", nextUrl)
    url.search = nextUrl.search
    return finish(req, NextResponse.redirect(url), authenticated)
  }
  if (path === "/admin" || path.startsWith("/admin/")) {
    if (!session || guard !== "admin") {
      const url = new URL("/login", nextUrl)
      url.searchParams.set("callbackUrl", path + nextUrl.search)
      return finish(req, NextResponse.redirect(url), authenticated)
    }
  }

  // ---- Client app area ----
  if (path === "/app" || path.startsWith("/app/")) {
    if (!session || guard !== "web") {
      const url = new URL("/login", nextUrl)
      url.searchParams.set("callbackUrl", path + nextUrl.search)
      return finish(req, NextResponse.redirect(url), authenticated)
    }
  }

  // ---- Admin API ----
  // `impersonation/stop` is called by the impersonated WEB session ("Return to
  // admin"), exactly like Laravel's route (web + auth, no admin guard).
  if (
    path.startsWith("/api/admin") &&
    path !== "/api/admin/impersonation/stop" &&
    (!session || guard !== "admin")
  ) {
    return finish(req, NextResponse.json({ message: "Unauthenticated." }, { status: 401 }), false)
  }

  return finish(req, NextResponse.next(), authenticated)
})

export const config = {
  // App + admin APIs, plus every page (anything that is not /api, /_next or a file).
  // Other API surfaces (webhooks, /api/v1, /api/auth) are deliberately left out:
  // their static security headers come from next.config.ts and they must not pay
  // for — or have large bodies buffered by — the proxy.
  matcher: ["/api/app/:path*", "/api/admin/:path*", "/((?!api/|_next/|.*\\..*).*)"],
}
