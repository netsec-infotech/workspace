import { prisma } from "@/lib/db"
import { getCurrentUser } from "@/lib/session"
import { env } from "@/lib/env"

/**
 * Hosts iyzico's subscription checkout — port of IyzicoCheckoutController@form.
 *
 * iyzico is the only gateway here that hands back embedded form markup instead
 * of a hosted page URL, so the form has to be rendered from our own origin.
 */

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<{ token: string }> }

function htmlEsc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function page(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  })
}

function errorPage(status: number, message: string): Response {
  return page(
    status,
    `<!doctype html><html><head><meta charset="utf-8"><title>Checkout</title></head>
<body style="font-family:ui-sans-serif,system-ui,sans-serif;padding:2.5rem;text-align:center">
<p>${htmlEsc(message)}</p></body></html>`
  )
}

export async function GET(_req: Request, ctx: Ctx): Promise<Response> {
  const { token } = await ctx.params

  const session = await prisma.iyzicoCheckoutSession.findUnique({ where: { token } })
  if (!session) return errorPage(404, "Checkout not found.")

  const user = await getCurrentUser()
  if (!user || user.id !== session.user_id) {
    return errorPage(403, "This checkout belongs to another account.")
  }

  if (session.expires_at.getTime() <= Date.now()) {
    return errorPage(410, "This checkout link has expired.")
  }

  const appName = htmlEsc(env.appName || "App")
  const cancelUrl = `${(env.appUrl || "").replace(/\/$/, "")}/app/pricing`

  // The form markup is returned by the iyzico Subscription API and carries its
  // own scripts, so it is rendered unescaped — it must never be user-supplied.
  return page(
    200,
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Secure checkout · ${appName}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin:0; padding:2.5rem 1rem; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; background:#f5f5f5; color:#171717; }
  .wrap { max-width: 48rem; margin: 0 auto; }
  h1 { font-size: 1.25rem; font-weight: 600; margin: 0 0 1.5rem; }
  .card { background:#fff; border-radius:0.75rem; padding:1.5rem; box-shadow:0 1px 3px rgb(0 0 0 / 0.1); }
  .back { display:inline-block; margin-top:1.5rem; font-size:0.875rem; color:#525252; }
  @media (prefers-color-scheme: dark) {
    body { background:#171717; color:#f5f5f5; }
    .card { background:#262626; box-shadow:none; }
    .back { color:#a3a3a3; }
  }
</style>
</head>
<body>
<div class="wrap">
  <h1>Secure checkout</h1>
  <div class="card">${session.checkout_form_content}</div>
  <a class="back" href="${htmlEsc(cancelUrl)}">&larr; Back to pricing</a>
</div>
</body>
</html>`
  )
}
