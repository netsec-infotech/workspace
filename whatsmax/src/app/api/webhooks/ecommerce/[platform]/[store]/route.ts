import crypto from "crypto"
import { webhookRateLimited } from "@/lib/rate-limit"
import { prisma } from "@/lib/db"
import { decryptJson, timingSafeEqual } from "@/lib/crypto"
import { dispatchProcessWebhook } from "@/modules/ecommerce/services/jobs"
import { isNewEvent, releaseEvent } from "@/modules/ecommerce/services/webhook-dedupe"

/**
 * Inbound ecommerce webhooks: /api/webhooks/ecommerce/{platform}/{store}?token=…
 *
 * Public endpoint (no session). Gated by the per-store secret token (primary
 * verification for all platforms), plus an optional per-platform HMAC signature
 * when the merchant supplied a signing secret. Deduped via inbound_webhook_events
 * (fail-open on DB errors) then handed to the `process-webhook` job. Responds 200
 * quickly so the platform does not retry endlessly; only a failure to queue the
 * job answers 503 (after releasing the dedupe row) so the delivery is retried. TS port of EcommerceWebhookController.php.
 */

type Ctx = { params: Promise<{ platform: string; store: string }> }

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex")
}

function hmacBase64(body: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(body).digest("base64")
}

export async function POST(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { platform, store: storeUuid } = await ctx.params
  const url = new URL(req.url)
  const rawBody = await req.text()

  let payload: Record<string, unknown> = {}
  try {
    payload = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {}
  } catch {
    payload = {}
  }

  const store = await prisma.ecommerceStore.findFirst({
    where: { uuid: storeUuid, platform },
  })
  if (!store || !store.webhook_secret) {
    return new Response("Forbidden", { status: 403 })
  }

  const webhookSecret = store.webhook_secret
  const queryToken = url.searchParams.get("token") ?? ""

  let topic = ""
  let eventId = ""

  if (platform === "shopify") {
    if (!timingSafeEqual(webhookSecret, queryToken)) {
      return new Response("Forbidden", { status: 403 })
    }
    // Optional HMAC layer — only when the merchant supplied the app secret key.
    const creds = decryptJson<Record<string, unknown>>(store.credentials) ?? {}
    const secret = creds.api_secret_key ? String(creds.api_secret_key) : null
    if (secret) {
      const expected = hmacBase64(rawBody, secret)
      const provided = req.headers.get("x-shopify-hmac-sha256") ?? ""
      if (!timingSafeEqual(expected, provided)) {
        return new Response("Invalid signature", { status: 401 })
      }
    }
    topic = req.headers.get("x-shopify-topic") ?? ""
    eventId = req.headers.get("x-shopify-webhook-id") || sha256(rawBody)
  } else if (platform === "woocommerce") {
    if (!timingSafeEqual(webhookSecret, queryToken)) {
      return new Response("Forbidden", { status: 403 })
    }
    const signature = req.headers.get("x-wc-webhook-signature")
    if (signature) {
      const expected = hmacBase64(rawBody, webhookSecret)
      if (!timingSafeEqual(expected, signature)) {
        return new Response("Invalid signature", { status: 401 })
      }
    }
    topic = req.headers.get("x-wc-webhook-topic") ?? ""
    eventId = req.headers.get("x-wc-webhook-id") || sha256(rawBody)
  } else if (platform === "bigcommerce") {
    // BigCommerce can't sign payloads; accept the token from URL or header.
    const token = queryToken || req.headers.get("x-webhook-token") || ""
    if (!timingSafeEqual(webhookSecret, token)) {
      return new Response("Forbidden", { status: 403 })
    }
    topic = String(payload.scope ?? "")
    eventId = String(payload.hash ?? "") || sha256(rawBody)
  } else {
    return new Response("Forbidden", { status: 403 })
  }

  if (topic === "") {
    return Response.json({ status: "ignored" })
  }

  const provider = `ecom_${platform}_${store.id}`.slice(0, 32)
  const dedupeId = `${topic}_${eventId}`.slice(0, 128)
  if (!(await isNewEvent(provider, dedupeId))) {
    return Response.json({ status: "duplicate" })
  }

  try {
    await dispatchProcessWebhook(store.id, topic, payload)
  } catch (e) {
    // The event is already marked seen: release it and ask the platform to retry,
    // otherwise its redelivery would be deduped away and the order lost.
    console.error("[ecommerce-webhook] dispatch failed:", (e as Error).message)
    await releaseEvent(provider, dedupeId)
    return Response.json({ status: "retry" }, { status: 503 })
  }

  return Response.json({ status: "ok" })
}
