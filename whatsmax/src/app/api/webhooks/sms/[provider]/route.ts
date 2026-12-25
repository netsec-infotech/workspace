import { NextResponse } from "next/server"
import { throttleWebhook } from "@/lib/rate-limit"
import { handler, fail } from "@/lib/api"
import { env } from "@/lib/env"
import {
  handleSmsStatusWebhook,
  isKnownSmsProvider,
} from "@/modules/broadcasting/services/sms-webhook"
import {
  secretsFromEnv,
  verifySmsWebhook,
} from "@/modules/broadcasting/services/sms-webhook-verify"

type Ctx = { params: Promise<{ provider: string }> }

function stringify(v: unknown): string {
  return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)
}

/**
 * Read the request once: raw body (needed for MessageBird's body hash), the
 * parsed body (JSON or form-encoded) and the query string.
 */
async function readRequest(req: Request) {
  const url = new URL(req.url)
  const query: Record<string, unknown> = {}
  for (const [k, v] of url.searchParams.entries()) query[k] = v

  let rawBody = ""
  const body: Record<string, unknown> = {}
  if (req.method !== "GET") {
    try {
      rawBody = await req.text()
    } catch {
      rawBody = ""
    }
    if (rawBody) {
      const contentType = req.headers.get("content-type") ?? ""
      try {
        if (contentType.includes("application/json")) {
          const parsed = JSON.parse(rawBody)
          if (parsed && typeof parsed === "object") Object.assign(body, parsed)
        } else {
          for (const [k, v] of new URLSearchParams(rawBody).entries()) body[k] = v
        }
      } catch {
        /* tolerate an unparseable body */
      }
    }
  }
  return { url, query, body, rawBody }
}

/**
 * POST|GET /api/webhooks/sms/{provider} — delivery-status callbacks from SMS
 * gateways. Mirrors SmsStatusWebhookController::handle(): verify the provider's
 * signature/token (401 on mismatch once a secret is configured), then always
 * answer 200 OK so providers don't retry on our processing.
 */
async function handle(req: Request, ctx: Ctx) {
  await throttleWebhook(req) // throttle:webhooks (routes/webhooks.php)
  const { provider } = await ctx.params
  if (!isKnownSmsProvider(provider)) return fail("Unknown provider.", 404)

  const { url, query, body, rawBody } = await readRequest(req)

  const headers: Record<string, string> = {}
  req.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value
  })

  const asStrings = (o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, stringify(v)]))

  // The gateway signed the public URL; behind a proxy req.url is the internal one.
  const publicUrl = `${env.appUrl.replace(/\/+$/, "")}${url.pathname}${url.search}`
  const verdict = verifySmsWebhook(
    {
      provider,
      urls: Array.from(new Set([publicUrl, req.url])),
      queryString: url.search.replace(/^\?/, ""),
      rawBody,
      bodyParams: asStrings(body),
      allParams: asStrings({ ...query, ...body }),
      headers,
      production: env.appEnv === "production",
    },
    secretsFromEnv()
  )
  if (!verdict.ok) return fail(verdict.reason, 401)

  await handleSmsStatusWebhook(provider, { ...query, ...body })

  return new NextResponse("OK", { status: 200 })
}

export const POST = handler(handle)

// Some gateways send GET DLR callbacks.
export const GET = handler(handle)
