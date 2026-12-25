import { HttpError } from "@/lib/api"
import { throttleWebhook } from "@/lib/rate-limit"
import { getGateway } from "@/modules/billing/registry"

/**
 * PUBLIC billing webhook endpoint (no auth) — dispatches to the matching gateway's
 * handleWebhook. Ports WebhookController's per-gateway methods into one dynamic
 * route. The gateway is responsible for signature verification, dedupe (via
 * inbound_webhook_events) and updating subscriptions/transactions. We respond 200
 * quickly so providers don't retry endlessly; the gateway returns its own status.
 */

type Ctx = { params: Promise<{ gateway: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  const { gateway } = await ctx.params

  // `throttle:webhooks` — 1000/min per IP (routes/web.php:83).
  try {
    await throttleWebhook(req)
  } catch (e) {
    if (e instanceof HttpError && e.status === 429) {
      return new Response("Too Many Requests", { status: 429, headers: e.headers })
    }
    // The limiter must never take the webhook endpoint down.
  }

  // Laravel only registers gateways whose config row is ENABLED and holds a
  // secret for the active mode (BillingGatewayRegistry::registerFromDatabase);
  // anything else answers 503 before the payload is even looked at. Checking
  // isConfigured() here matters for security too: a disabled gateway has no
  // secrets loaded, so its signature check could not be trusted.
  const impl = await getGateway(gateway)
  if (!impl || !impl.isConfigured()) {
    return new Response("Gateway not configured", { status: 503 })
  }

  try {
    return await impl.handleWebhook(req)
  } catch (e) {
    console.error(`[webhook:${gateway}] unhandled error:`, (e as Error).message)
    // 500 lets the provider retry; the gateway dedupe lock is released on throw.
    return new Response("Webhook error", { status: 500 })
  }
}

/**
 * Some providers (PayPal) ping the endpoint with GET during configuration; respond
 * OK so the webhook can be saved.
 */
export async function GET(): Promise<Response> {
  return new Response("OK", { status: 200 })
}
