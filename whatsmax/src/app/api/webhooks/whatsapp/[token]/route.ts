import { env } from "@/lib/env"
import { webhookRateLimited } from "@/lib/rate-limit"
import { safeEqual } from "@/modules/whatsapp/services/inbound-mapping"
import { intakeWhatsappWebhook } from "@/modules/whatsapp/services/webhook-intake"
import {
  findWabaByWebhookToken,
  resolveWebhookAppSecret,
  verifyMetaHmac,
} from "@/modules/whatsapp/services/webhook-security"

type Ctx = { params: Promise<{ token: string }> }

/** Meta webhook verification handshake (the URL token is the verify token). */
export async function GET(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { token } = await ctx.params
  const waba = await findWabaByWebhookToken(token)
  if (!waba) return new Response("Invalid verify token", { status: 403 })

  const url = new URL(req.url)
  const mode = url.searchParams.get("hub.mode")
  const verifyToken = url.searchParams.get("hub.verify_token")
  const challenge = url.searchParams.get("hub.challenge")
  if (mode === "subscribe" && safeEqual(verifyToken, token)) {
    return new Response(challenge ?? "", { status: 200 })
  }
  return new Response("Bad Request", { status: 400 })
}

export async function POST(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { token } = await ctx.params
  const raw = await req.text()

  const waba = await findWabaByWebhookToken(token)
  if (!waba) {
    console.warn("[whatsapp-webhook] unknown token")
    return new Response("Invalid verify token", { status: 403 })
  }

  // HMAC verification (X-Hub-Signature-256).
  const appSecret = await resolveWebhookAppSecret(waba)
  const signature = req.headers.get("x-hub-signature-256")
  if (appSecret) {
    if (!verifyMetaHmac(raw, signature, appSecret)) {
      console.warn("[whatsapp-webhook] signature mismatch", { workspaceId: waba.workspace_id })
      return new Response("Invalid signature", { status: 401 })
    }
  } else if (env.appEnv === "production") {
    console.error("[whatsapp-webhook] no app secret configured", { workspaceId: waba.workspace_id })
    return new Response("App secret not configured", { status: 401 })
  } else {
    console.warn("[whatsapp-webhook] unsigned (no app secret)", { workspaceId: waba.workspace_id })
  }

  let payload: Record<string, unknown> = {}
  try {
    payload = raw ? JSON.parse(raw) : {}
  } catch {
    /* keep {} */
  }

  // Dedupe, enqueue on the `inbound` queue and answer Meta fast — template
  // status, phone-number updates, messages and delivery statuses are all handled
  // by the queued processor (ProcessInboundMessageJob parity).
  const result = await intakeWhatsappWebhook(payload, "whatsapp-webhook")
  if (result === "failed") {
    // Nothing was persisted and the dedup claims were released: a non-2xx makes
    // Meta redeliver instead of the event being lost.
    return Response.json({ ok: false }, { status: 500 })
  }

  return Response.json({ ok: true, status: "ok" })
}
