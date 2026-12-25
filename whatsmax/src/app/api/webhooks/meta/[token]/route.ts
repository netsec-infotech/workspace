import crypto from "crypto"
import { webhookRateLimited } from "@/lib/rate-limit"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"
import { intakeMetaWebhook } from "@/modules/inbox/services/meta-inbound"

/**
 * Meta Messenger + Instagram webhook endpoint — the Next.js port of the Laravel
 * MetaWebhookController (verify + receive).
 *
 * The URL `token` is the verify token, matched against the shared Meta App
 * credentials (`meta_app` IntegrationConfig). Inbound `POST`s are HMAC-verified
 * with the app secret (`X-Hub-Signature-256`) before being queued on
 * `QUEUES.inbound` (`intakeMetaWebhook` → workers/handlers/inbox-inbound.ts →
 * `processMetaPayload`), which handles `object: "page"` (Messenger) and
 * `object: "instagram"`. We ack with 200 as soon as the job is queued.
 */

type Ctx = { params: Promise<{ token: string }> }

interface MetaAppCreds {
  app_secret?: string
  verify_token?: string
  [k: string]: unknown
}

/** Load the shared Meta App credentials (verify token + app secret). */
async function loadMetaCreds(): Promise<MetaAppCreds | null> {
  // Central resolver: canonical `meta_app` slug, legacy `meta` rows honoured.
  const meta = await resolveMetaLoose()
  if (!meta) return null
  return { app_secret: meta.appSecret, verify_token: meta.verifyToken }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

/** Verification handshake: GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=… */
export async function GET(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { token } = await ctx.params
  const url = new URL(req.url)
  const mode = url.searchParams.get("hub.mode")
  const verifyToken = url.searchParams.get("hub.verify_token")
  const challenge = url.searchParams.get("hub.challenge")

  const creds = await loadMetaCreds()
  const configured = creds?.verify_token ?? ""

  if (
    mode === "subscribe" &&
    configured !== "" &&
    verifyToken != null &&
    timingSafeEqualStr(configured, verifyToken) &&
    timingSafeEqualStr(configured, token)
  ) {
    return new Response(challenge ?? "", { status: 200 })
  }
  return new Response("Forbidden", { status: 403 })
}

export async function POST(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req) // throttle:webhooks (routes/webhooks.php)
  if (limited) return limited
  const { token } = await ctx.params
  const raw = await req.text()

  const creds = await loadMetaCreds()
  const verifyToken = creds?.verify_token ?? ""

  // The URL token must match the configured verify token.
  if (verifyToken === "" || !timingSafeEqualStr(verifyToken, token)) {
    console.warn("[meta-webhook] invalid token")
    return new Response("Forbidden", { status: 403 })
  }

  // Signature verification (X-Hub-Signature-256 = "sha256=" + HMAC(appSecret, body)).
  const appSecret = creds?.app_secret ?? ""
  if (appSecret) {
    const expected = "sha256=" + crypto.createHmac("sha256", appSecret).update(raw).digest("hex")
    const provided = req.headers.get("x-hub-signature-256") ?? ""
    if (!provided || !timingSafeEqualStr(expected, provided)) {
      console.warn("[meta-webhook] signature mismatch")
      return new Response("Invalid signature", { status: 401 })
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[meta-webhook] app secret not configured")
    return new Response("App secret not configured", { status: 401 })
  } else {
    console.warn("[meta-webhook] unsigned request accepted (non-production)")
  }

  let payload: Record<string, unknown> = {}
  try {
    payload = raw ? JSON.parse(raw) : {}
  } catch {
    return Response.json({ status: "ok" })
  }

  const object = payload.object
  if (object !== "page" && object !== "instagram") {
    return Response.json({ status: "ok" })
  }

  // Queue it (ProcessInboundInboxMessageJob: 5 tries with back-off) and ack at
  // once. Only when both the queue AND the inline fallback fail do we answer
  // 5xx — the processor has released its dedup rows, so Meta's redelivery is
  // processed instead of being discarded as a duplicate.
  const result = await intakeMetaWebhook(payload)
  if (result === "failed") {
    return Response.json({ status: "error" }, { status: 500 })
  }

  return Response.json({ status: "ok" })
}
