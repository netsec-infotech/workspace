import { prisma } from "@/lib/db"
import { resolveMeta } from "@/modules/integrations/credential-resolver"
import { appAccessToken, globalVerifyToken } from "@/modules/whatsapp/services/webhook-security"
import { whatsappGlobalWebhookUrl } from "@/modules/whatsapp/services/embedded-signup"
import { wabaAccessToken } from "@/modules/whatsapp/services/cloud-api"
import { FAILURE, SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run whatsapp:register-webhook -- [--waba=<id>] [--dry-run]` — mirrors
 * WhatsappWebhookRegisterCommand: registers the global WhatsApp webhook
 * callback URL with the Meta app, subscribes each active WABA to the app and
 * verifies the subscription.
 */
const opts = flags({ waba: { type: "string" }, "dry-run": { type: "boolean", default: false } })

const GRAPH = "https://graph.facebook.com/v20.0"
const FIELDS =
  "messages,message_template_status_update,phone_number_name_update,phone_number_quality_update,account_update"

async function graph(method: "GET" | "POST", path: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH}/${path}`)
  const init: RequestInit = { method }
  if (method === "GET") {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  } else {
    init.headers = { "Content-Type": "application/x-www-form-urlencoded" }
    init.body = new URLSearchParams(params).toString()
  }
  const res = await fetch(url, init)
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try {
    json = JSON.parse(text)
  } catch {
    // non-JSON body
  }
  return { ok: res.ok, status: res.status, body: text, json }
}

run(async () => {
  const meta = await resolveMeta()
  if (!meta) {
    out.error("Meta App credentials not configured. Go to Admin → Integrations → Meta App.")
    return FAILURE
  }

  const appToken = appAccessToken(meta.appId, meta.appSecret)
  const callbackUrl = whatsappGlobalWebhookUrl()
  const verifyToken = globalVerifyToken(meta.appId, meta.appSecret)

  out.line()
  out.label("App ID:", meta.appId)
  out.label("Callback URL:", callbackUrl)
  out.label("Verify Token:", `${verifyToken.slice(0, 16)}…`)
  out.line()

  if (opts["dry-run"]) {
    out.warn(`[dry-run] Would POST to: ${GRAPH}/${meta.appId}/subscriptions`)
    out.warn(`[dry-run] With fields: ${FIELDS}`)
    return SUCCESS
  }

  // ── Step 1: register the global callback URL at app level ────────────────
  out.line("\x1b[33mStep 1:\x1b[0m Registering global callback URL with Meta App…")
  const res = await graph("POST", `${meta.appId}/subscriptions`, {
    access_token: appToken,
    object: "whatsapp_business_account",
    callback_url: callbackUrl,
    verify_token: verifyToken,
    fields: FIELDS,
  })
  if (!res.ok) {
    out.error(`FAILED. Meta returned HTTP ${res.status}`)
    out.error(`Response: ${res.body}`)
    out.line()
    out.line("\x1b[33mCommon causes:\x1b[0m")
    out.line("  • App is in Development mode and the WABA is not a test WABA")
    out.line("  • App Secret is incorrect")
    out.line("  • Callback URL is not publicly reachable by Meta")
    out.line(`  • The verify token check at GET ${callbackUrl} returned non-200`)
    out.line()
    out.line(
      `Test manually: curl "${callbackUrl}?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=TESTCHALLENGE"`
    )
    return FAILURE
  }
  out.info("✓ Global callback URL registered with Meta.")

  // ── Step 2: subscribe each WABA to the app ───────────────────────────────
  const wabas = await prisma.whatsappBusinessAccount.findMany({
    where: { status: "active", ...(opts.waba ? { waba_id: opts.waba } : {}) },
    orderBy: { id: "asc" },
  })
  if (wabas.length === 0) {
    out.warn("No active WABAs found in database. Connect a WABA first via Channel Setup.")
    return SUCCESS
  }

  out.line()
  out.line(`\x1b[33mStep 2:\x1b[0m Subscribing ${wabas.length} WABA(s) to the app…`)
  for (const waba of wabas) {
    out.line(`  WABA ${waba.waba_id}…`)
    const token = wabaAccessToken(waba) ?? meta.systemUserToken
    if (!token) {
      out.warn(`  ⚠ No access token for WABA ${waba.waba_id} — skipping subscribed_apps call`)
      continue
    }
    // Try the app token first, fall back to the WABA user token.
    let sub = await graph("POST", `${waba.waba_id}/subscribed_apps`, { access_token: appToken })
    if (!sub.ok) sub = await graph("POST", `${waba.waba_id}/subscribed_apps`, { access_token: token })
    if (sub.ok) out.info(`  ✓ WABA ${waba.waba_id} subscribed.`)
    else out.error(`  ✗ WABA ${waba.waba_id} subscription failed: ${sub.body}`)
  }

  // ── Step 3: verify the subscription was recorded ─────────────────────────
  out.line()
  out.line("\x1b[33mStep 3:\x1b[0m Verifying subscription in Meta…")
  const check = await graph("GET", `${meta.appId}/subscriptions`, { access_token: appToken })
  if (check.ok) {
    const data = Array.isArray(check.json.data) ? (check.json.data as Record<string, unknown>[]) : []
    const subs = data.filter((s) => s.object === "whatsapp_business_account")
    if (subs.length === 0) {
      out.warn("  ⚠ No whatsapp_business_account subscriptions found in Meta. The POST may have failed silently.")
    }
    for (const sub of subs) {
      // Meta reports subscription state as an `active` boolean; fall back to `status`.
      const active = sub.active === true || sub.status === "active"
      const fields = Array.isArray(sub.fields)
        ? (sub.fields as { name?: string }[]).map((f) => String(f.name ?? ""))
        : []
      out.line(`  Status: ${active ? "\x1b[32mactive\x1b[0m" : `\x1b[31m${String(sub.status ?? "inactive")}\x1b[0m`}`)
      out.line(`  Callback: ${String(sub.callback_url ?? "unknown")}`)
      out.line(`  Fields: ${fields.join(", ")}`)
      out.line(
        `  Inbound (messages): ${
          fields.includes("messages")
            ? "\x1b[32msubscribed\x1b[0m"
            : "\x1b[31mMISSING — inbound webhooks will not arrive\x1b[0m"
        }`
      )
    }
  } else {
    out.warn(`  Could not verify subscription: ${check.body}`)
  }

  out.line()
  out.info("Done. Test the endpoint:")
  out.line(`  curl "${callbackUrl}?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=HELLO"`)
  out.line("  Expected response: HELLO")
  return SUCCESS
})
