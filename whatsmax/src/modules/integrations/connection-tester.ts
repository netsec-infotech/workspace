import { writeTest } from "@/lib/storage-manager"
import { canonicalProvider } from "./credential-resolver"

/**
 * Connection tester — port of App\Modules\Integrations\Services\ConnectionTester.
 *
 * Dispatch is by CANONICAL provider / prefix (`meta_app`, `oauth_*`, `llm_*`,
 * `sms_*`, `storage_*`), so a row stored under a legacy slug (`meta`, `openai`,
 * `linkedin`, `s3`, …) is probed exactly like its canonical counterpart instead
 * of falling through to a "something is set → OK" check. Failures carry the
 * provider's own error text, as Laravel's do.
 */

export type TestResult = { ok: boolean; message: string }
type Creds = Record<string, string>

async function json(res: Response): Promise<Record<string, unknown>> {
  return ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
}

/** `$resp->json()['error']['message']` with a fallback. */
function errorMessage(body: Record<string, unknown>, fallback: string): string {
  const error = body.error
  if (error && typeof error === "object") {
    const message = (error as Record<string, unknown>).message
    if (typeof message === "string" && message) return message
  }
  if (typeof error === "string" && error) return error
  return fallback
}

const SECRET_KEYS = new Set([
  "api_key",
  "api_secret",
  "app_secret",
  "client_secret",
  "secret",
  "system_user_token",
  "refresh_token",
  "auth_token",
])

/** Never let a credential that travelled in a URL leak into a stored message. */
function scrub(message: string, creds: Creds): string {
  let out = message
  for (const [key, value] of Object.entries(creds)) {
    if (SECRET_KEYS.has(key) && value && value.length >= 8) out = out.split(value).join("[redacted]")
  }
  return out.replace(/([?&](?:key|access_token|api_secret)=)[^&\s"']+/gi, "$1[redacted]")
}

async function testMeta(creds: Creds): Promise<TestResult> {
  const token = creds.system_user_token ?? ""
  if (!token) return { ok: false, message: "System user token is not configured." }
  const res = await fetch(
    `https://graph.facebook.com/v20.0/me?access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(10_000) }
  )
  const body = await json(res)
  if (res.ok && body.id != null) {
    return { ok: true, message: `Connected. User ID: ${String(body.id)}` }
  }
  return { ok: false, message: errorMessage(body, "Meta API error.") }
}

function testOAuth(creds: Creds): TestResult {
  const id = creds.client_id || creds.client_key || ""
  const secret = creds.client_secret || ""
  if (!id || !secret) return { ok: false, message: "Client ID and Secret are required." }
  return {
    ok: true,
    message: "Credentials are present. OAuth flow will validate them at runtime.",
  }
}

async function testLlm(provider: string, creds: Creds): Promise<TestResult> {
  const apiKey = creds.api_key ?? ""
  if (!apiKey) return { ok: false, message: "API key is required." }

  // Laravel sends a 1-token completion against a pinned model id. Pinned ids get
  // retired, which would turn a valid key into a red badge, so the port
  // authenticates against the model listing instead and reports the provider's
  // own error text on failure.
  if (provider.includes("openai")) {
    const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` }
    if (creds.organization_id) headers["openai-organization"] = creds.organization_id
    const res = await fetch("https://api.openai.com/v1/models", {
      headers,
      signal: AbortSignal.timeout(15_000),
    })
    return res.ok
      ? { ok: true, message: "OpenAI connection successful." }
      : { ok: false, message: errorMessage(await json(res), "OpenAI error.") }
  }
  if (provider.includes("anthropic")) {
    const res = await fetch("https://api.anthropic.com/v1/models", {
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(15_000),
    })
    return res.ok
      ? { ok: true, message: "Anthropic connection successful." }
      : { ok: false, message: errorMessage(await json(res), "Anthropic error.") }
  }
  if (provider.includes("gemini")) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(15_000) }
    )
    return res.ok
      ? { ok: true, message: "Gemini connection successful." }
      : { ok: false, message: errorMessage(await json(res), "Gemini error.") }
  }
  return { ok: false, message: "Unknown LLM provider." }
}

async function testSms(provider: string, creds: Creds): Promise<TestResult> {
  if (provider.includes("twilio")) {
    const sid = creds.account_sid ?? ""
    const token = creds.auth_token ?? ""
    if (!sid || !token) return { ok: false, message: "Account SID and Auth Token required." }
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}.json`,
      {
        headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
        signal: AbortSignal.timeout(10_000),
      }
    )
    const body = await json(res)
    return res.ok
      ? { ok: true, message: `Twilio account connected: ${String(body.friendly_name ?? "")}` }
      : { ok: false, message: String(body.message ?? "Twilio error.") }
  }
  if (provider.includes("nexmo")) {
    const key = creds.api_key ?? ""
    const secret = creds.api_secret ?? ""
    if (!key || !secret) return { ok: false, message: "API Key and Secret required." }
    const res = await fetch(
      `https://rest.nexmo.com/account/get-balance?api_key=${encodeURIComponent(key)}&api_secret=${encodeURIComponent(secret)}`,
      { signal: AbortSignal.timeout(10_000) }
    )
    const body = await json(res)
    return res.ok
      ? { ok: true, message: `Vonage balance: ${String(body.value ?? "?")} EUR` }
      : { ok: false, message: String(body["error-text"] ?? "Vonage error.") }
  }
  if (provider.includes("messagebird")) {
    const key = creds.api_key ?? ""
    if (!key) return { ok: false, message: "API Key required." }
    const res = await fetch("https://rest.messagebird.com/balance", {
      headers: { authorization: `AccessKey ${key}` },
      signal: AbortSignal.timeout(10_000),
    })
    const body = await json(res)
    return res.ok
      ? {
          ok: true,
          message: `MessageBird balance: ${String(body.amount ?? "?")} ${String(body.type ?? "")}`,
        }
      : { ok: false, message: "MessageBird error." }
  }
  // Remaining SMS gateways: just validate a key is present.
  return creds.api_key
    ? { ok: true, message: "Credentials are present. Live test requires sending a message." }
    : { ok: false, message: "API key is required." }
}

/** Live Text Search — a bad key must not get a green badge (testGooglePlaces). */
async function testGooglePlaces(creds: Creds): Promise<TestResult> {
  const key = creds.api_key ?? ""
  if (!key) return { ok: false, message: "API Key is required." }
  const qs = new URLSearchParams({ query: "restaurants in New York", key, maxResultCount: "1" })
  const res = await fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?${qs}`, {
    signal: AbortSignal.timeout(10_000),
  })
  const body = await json(res)
  const status = typeof body.status === "string" ? body.status : ""
  if (status === "OK" || status === "ZERO_RESULTS") {
    return { ok: true, message: "Google Places API connected." }
  }
  const detail = typeof body.error_message === "string" && body.error_message ? body.error_message : null
  return {
    ok: false,
    message: detail ?? `Places API error: ${status || `HTTP ${res.status}`}`,
  }
}

async function testGoogleWorkspace(creds: Creds): Promise<TestResult> {
  if (!creds.client_id || !creds.client_secret || !creds.refresh_token) {
    return { ok: false, message: "Client ID, Client Secret and Refresh Token are required." }
  }
  // Exchange the refresh token for an access token — proves the grant is valid.
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.client_id,
      client_secret: creds.client_secret,
      refresh_token: creds.refresh_token,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const body = await json(res)
  return res.ok && typeof body.access_token === "string" && body.access_token
    ? { ok: true, message: "Google Workspace connection successful." }
    : {
        ok: false,
        message: String(body.error_description ?? body.error ?? "Google token exchange failed."),
      }
}

async function testQdrant(creds: Creds): Promise<TestResult> {
  const url = (creds.url ?? "").replace(/\/+$/, "")
  if (!url) return { ok: false, message: "Qdrant URL is required." }
  const res = await fetch(`${url}/collections`, {
    headers: creds.api_key ? { "api-key": creds.api_key } : {},
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) return { ok: false, message: `Qdrant error: ${res.status}` }
  const body = await json(res)
  const result = body.result as { collections?: unknown[] } | undefined
  const count = Array.isArray(result?.collections) ? result.collections.length : 0
  return { ok: true, message: `Qdrant connected. Collections: ${count}` }
}

/** Which probe a stored slug gets — exported for unit tests. */
export function testerKind(
  storedProvider: string
): "meta" | "oauth" | "llm" | "sms" | "google_places" | "google_workspace" | "qdrant" | "storage" | "none" {
  const provider = canonicalProvider(storedProvider) ?? storedProvider
  if (provider === "meta_app") return "meta"
  if (provider.startsWith("oauth_")) return "oauth"
  if (provider.startsWith("llm_")) return "llm"
  if (provider.startsWith("sms_")) return "sms"
  if (provider === "google_places") return "google_places"
  if (provider === "google_workspace") return "google_workspace"
  if (provider === "qdrant") return "qdrant"
  if (provider.startsWith("storage_")) return "storage"
  return "none"
}

/** ConnectionTester::test — never throws; the caller persists the result. */
export async function testConnection(storedProvider: string, creds: Creds): Promise<TestResult> {
  const provider = canonicalProvider(storedProvider) ?? storedProvider
  try {
    let result: TestResult
    switch (testerKind(storedProvider)) {
      case "meta":
        result = await testMeta(creds)
        break
      case "oauth":
        result = testOAuth(creds)
        break
      case "llm":
        result = await testLlm(provider, creds)
        break
      case "sms":
        result = await testSms(provider, creds)
        break
      case "google_places":
        result = await testGooglePlaces(creds)
        break
      case "google_workspace":
        result = await testGoogleWorkspace(creds)
        break
      case "qdrant":
        result = await testQdrant(creds)
        break
      case "storage":
        // Real write-test (put + delete a tiny file) via the storage manager.
        result = await writeTest(provider, creds)
        break
      default:
        result = { ok: false, message: "No test available for this provider." }
    }
    return { ok: result.ok, message: scrub(result.message, creds) }
  } catch (err) {
    const name = err instanceof Error ? err.name : ""
    const message =
      name === "TimeoutError" || name === "AbortError"
        ? "Connection timed out."
        : (err as Error).message || "Connection failed."
    return { ok: false, message: scrub(message, creds) }
  }
}
