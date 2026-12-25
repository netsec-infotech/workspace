import { env } from "@/lib/env"
import { webhookRateLimited } from "@/lib/rate-limit"
import { safeEqual } from "@/modules/whatsapp/services/inbound-mapping"
import { intakeWhatsappWebhook } from "@/modules/whatsapp/services/webhook-intake"
import {
  resolveSystemMetaCredentials,
  globalVerifyToken,
  verifyMetaHmac,
} from "@/modules/whatsapp/services/webhook-security"

/**
 * Global WhatsApp webhook — one callback URL shared by every embedded-signup
 * WABA. Port of WhatsappWebhookController::verifyGlobal / receiveGlobal.
 */

export async function GET(req: Request) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const meta = await resolveSystemMetaCredentials()
  if (!meta?.appId || !meta.appSecret) {
    return new Response("Meta credentials not configured", { status: 403 })
  }
  const expected = globalVerifyToken(meta.appId, meta.appSecret)

  const url = new URL(req.url)
  const mode = url.searchParams.get("hub.mode")
  const verifyToken = url.searchParams.get("hub.verify_token")
  const challenge = url.searchParams.get("hub.challenge")
  if (mode === "subscribe" && safeEqual(verifyToken, expected)) {
    return new Response(challenge ?? "", { status: 200 })
  }
  return new Response("Bad Request", { status: 400 })
}

export async function POST(req: Request) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const raw = await req.text()

  const meta = await resolveSystemMetaCredentials()
  const appSecret = meta?.appSecret ?? null
  const signature = req.headers.get("x-hub-signature-256")
  if (appSecret) {
    if (!verifyMetaHmac(raw, signature, appSecret)) {
      console.warn("[whatsapp-webhook-global] signature mismatch")
      return new Response("Invalid signature", { status: 401 })
    }
  } else if (env.appEnv === "production") {
    console.error("[whatsapp-webhook-global] no app secret configured")
    return new Response("App secret not configured", { status: 401 })
  } else {
    console.warn("[whatsapp-webhook-global] unsigned (no app secret)")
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
  const result = await intakeWhatsappWebhook(payload, "whatsapp-webhook-global")
  if (result === "failed") {
    // Nothing was persisted and the dedup claims were released: a non-2xx makes
    // Meta redeliver instead of the event being lost.
    return Response.json({ ok: false }, { status: 500 })
  }

  return Response.json({ ok: true, status: "ok" })
}
