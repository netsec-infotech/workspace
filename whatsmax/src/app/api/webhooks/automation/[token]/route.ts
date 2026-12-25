import { webhookRateLimited } from "@/lib/rate-limit"
import {
  findAutomationByToken,
  handleWebhookDelivery,
  parseRequest,
} from "@/modules/automation/services/webhook-intake"

/**
 * PUBLIC automation webhook receiver (no auth) —
 * POST /api/webhooks/automation/{token}. One URL per automation; the platform
 * preset saved on the trigger (Shopify, WooCommerce or custom) decides how the
 * request is verified and how the payload is read.
 *
 * Ports AutomationWebhookController@receive and extends it: HMAC verification,
 * event filtering, redelivery de-duplication, payload-driven contact matching
 * and a delivery log. Answers 202 quickly either way so callers don't retry;
 * the run itself executes on the queue.
 */

type Ctx = { params: Promise<{ token: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { token } = await ctx.params

  const automation = await findAutomationByToken(token)
  if (!automation) {
    return Response.json({ error: "Automation not found or inactive." }, { status: 404 })
  }

  // Read the body once: the signature is computed over the raw bytes.
  const parsed = await parseRequest(req)
  const result = await handleWebhookDelivery(automation, req, parsed)
  return Response.json(result.body, { status: result.httpStatus })
}

/**
 * Some platforms (and most "test this URL" buttons) probe with a GET before
 * they will save an endpoint. Answering 200 lets that check pass without
 * pretending a run happened.
 */
export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  const limited = await webhookRateLimited(req)
  if (limited) return limited
  const { token } = await ctx.params
  const automation = await findAutomationByToken(token)
  if (!automation) {
    return Response.json({ error: "Automation not found or inactive." }, { status: 404 })
  }
  return Response.json({ status: "ready" })
}
