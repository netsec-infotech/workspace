import type { ChannelAccount, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { decryptJson } from "@/lib/crypto"
import { getQueue, QUEUES } from "@/lib/queue"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"
import { GRAPH_BASE } from "@/modules/whatsapp/services/cloud-api"

/**
 * Port of App\Modules\Inbox\Services\MetaWebhookSubscriptionService.
 *
 * Owns the two Meta webhook subscriptions an Instagram/Messenger channel needs
 * to receive inbound messages, plus the diagnostics for them:
 *
 *   1. App-level  – POST /{app-id}/subscriptions ties the `page` / `instagram`
 *      object to our /api/webhooks/meta/{verify_token} callback URL.
 *   2. Page-level – POST /{page-id}/subscribed_apps subscribes the specific
 *      Facebook Page (or the Page linked to the IG account) to the app.
 *
 * Either one missing means Meta silently delivers nothing — the account still
 * "connects" fine, which is exactly the "connected but no messages in the
 * inbox" support case. health() checks both plus the local pipeline;
 * resubscribe() re-runs both for an already-connected account.
 */

export type MetaObject = "page" | "instagram"

type Json = Record<string, unknown>

export interface SubscriptionResult {
  ok: boolean
  error: string | null
}

export interface HealthCheck {
  key: string
  ok: boolean
  severity: "error" | "warning" | "info"
  detail: string
}

export interface ResubscribeStep {
  key: string
  ok: boolean
  detail: string
}

const APP_FIELDS: Record<MetaObject, string> = {
  page: "messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads",
  instagram: "messages,messaging_postbacks,message_reactions",
}

const PAGE_FIELDS: Record<MetaObject, string> = {
  page: "messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads",
  instagram: "messages,messaging_postbacks,message_reactions,message_reads",
}

const WORKER_HINT = "pnpm worker"

/** Callback URL Meta must call — `url('/webhooks/meta/'.$verifyToken)` in Laravel. */
export function metaWebhookUrl(verifyToken: string): string {
  return `${env.appUrl.replace(/\/+$/, "")}/api/webhooks/meta/${verifyToken}`
}

export function metaObjectFor(channel: string): MetaObject {
  return channel === "instagram" ? "instagram" : "page"
}

interface GraphResponse {
  ok: boolean
  status: number
  json: Json
}

async function graph(
  method: "GET" | "POST",
  url: string,
  opts: { query?: Record<string, string>; body?: Record<string, string>; bearer?: string } = {}
): Promise<GraphResponse> {
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : ""
  const headers: Record<string, string> = {}
  if (opts.bearer) headers.Authorization = `Bearer ${opts.bearer}`
  if (opts.body) headers["Content-Type"] = "application/json"
  const res = await fetch(`${url}${qs}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: AbortSignal.timeout(30_000),
  })
  const text = await res.text()
  let json: Json = {}
  try {
    json = text ? (JSON.parse(text) as Json) : {}
  } catch {
    /* keep {} */
  }
  return { ok: res.ok, status: res.status, json }
}

/** GET against Graph with a Bearer token — shared with the connect flows. */
export function graphGetWithToken(path: string, token: string, query: Record<string, string> = {}) {
  return graph("GET", `${GRAPH_BASE}/${path}`, { query, bearer: token })
}

export function graphErrorMessage(json: Json): string | null {
  const err = json.error as Json | undefined
  return typeof err?.message === "string" ? err.message : null
}

// ── Subscriptions ────────────────────────────────────────────────────────────

/**
 * Register the app-level webhook subscription for the given object
 * ('page' for Messenger, 'instagram' for Instagram). Idempotent on Meta.
 */
export async function registerAppWebhook(object: MetaObject): Promise<SubscriptionResult> {
  const meta = await resolveMetaLoose()
  const appId = meta?.appId
  const appSecret = meta?.appSecret
  const verifyToken = meta?.verifyToken

  if (!appId || !appSecret || !verifyToken) {
    console.warn("[meta-webhook] cannot register app subscription — missing app id/secret/verify token", {
      object,
      has_app_id: Boolean(appId),
      has_app_secret: Boolean(appSecret),
      has_verify_token: Boolean(verifyToken),
    })
    return {
      ok: false,
      error:
        "Meta App ID, App Secret or Verify Token is not configured in Admin → Integrations → Meta App.",
    }
  }

  const callbackUrl = metaWebhookUrl(verifyToken)

  try {
    const res = await graph("POST", `${GRAPH_BASE}/${appId}/subscriptions`, {
      body: {
        access_token: `${appId}|${appSecret}`,
        object,
        callback_url: callbackUrl,
        verify_token: verifyToken,
        fields: APP_FIELDS[object] ?? "messages",
      },
    })

    if (!res.ok) {
      console.warn("[meta-webhook] app subscription registration failed", {
        object,
        status: res.status,
        response: res.json,
      })
      return {
        ok: false,
        error:
          graphErrorMessage(res.json) ??
          "Meta rejected the webhook registration. Make sure the app URL is public HTTPS.",
      }
    }

    return { ok: true, error: null }
  } catch (e) {
    console.warn("[meta-webhook] app subscription registration exception", {
      object,
      error: (e as Error).message,
    })
    return { ok: false, error: (e as Error).message }
  }
}

/**
 * Subscribe a Facebook Page to the app for the given object's messaging
 * fields. Required per page — without it Meta delivers no events for that
 * page (or its linked Instagram account).
 */
export async function subscribePage(
  pageId: string,
  pageToken: string,
  object: MetaObject
): Promise<SubscriptionResult> {
  if (pageId === "" || pageToken === "") {
    return { ok: false, error: "Missing page id or page access token." }
  }

  try {
    const res = await graph("POST", `${GRAPH_BASE}/${encodeURIComponent(pageId)}/subscribed_apps`, {
      bearer: pageToken,
      body: { subscribed_fields: PAGE_FIELDS[object] ?? "messages" },
    })

    if (!res.ok) {
      console.warn("[meta-webhook] page subscription failed", {
        object,
        page_id: pageId,
        status: res.status,
        response: res.json,
      })
      return {
        ok: false,
        error: graphErrorMessage(res.json) ?? "Meta rejected the page subscription.",
      }
    }

    return { ok: true, error: null }
  } catch (e) {
    console.warn("[meta-webhook] page subscription exception", {
      object,
      page_id: pageId,
      error: (e as Error).message,
    })
    return { ok: false, error: (e as Error).message }
  }
}

/**
 * Re-run both subscriptions for an already-connected account. Fixes accounts
 * connected by older versions that never subscribed the page, and re-registers
 * the callback URL after an APP_URL / verify-token change.
 */
export async function resubscribe(
  account: ChannelAccount
): Promise<{ ok: boolean; steps: ResubscribeStep[] }> {
  const object = metaObjectFor(account.channel)
  const steps: ResubscribeStep[] = []

  const app = await registerAppWebhook(object)
  steps.push({
    key: "app_subscription",
    ok: app.ok,
    detail: app.ok ? "App webhook subscription registered." : String(app.error),
  })

  const ctx = await resolvePageContext(account)
  if (ctx.pageId === null) {
    steps.push({ key: "page_subscription", ok: false, detail: String(ctx.error) })
  } else {
    const page = await subscribePage(ctx.pageId, ctx.pageToken, object)
    steps.push({
      key: "page_subscription",
      ok: page.ok,
      detail: page.ok
        ? `Page ${ctx.pageId} subscribed to messaging webhooks.`
        : String(page.error),
    })
  }

  return { ok: steps.every((s) => s.ok), steps }
}

// ── Diagnostics ──────────────────────────────────────────────────────────────

/**
 * Diagnose why an account might not be receiving messages. Each check:
 * key + ok + severity (error|warning|info) + human-readable detail.
 */
export async function health(
  account: ChannelAccount
): Promise<{ ok: boolean; checks: HealthCheck[] }> {
  const meta = await resolveMetaLoose()
  const appId = meta?.appId ?? ""
  const appSecret = meta?.appSecret ?? ""
  const verifyToken = meta?.verifyToken ?? ""
  const object = metaObjectFor(account.channel)

  const checks: HealthCheck[] = []

  // 1. Platform credentials
  const credsOk = Boolean(appId && appSecret && verifyToken)
  checks.push({
    key: "app_credentials",
    ok: credsOk,
    severity: "error",
    detail: credsOk
      ? "Meta App credentials are configured."
      : "Meta App ID, App Secret or Verify Token missing — configure them in Admin → Integrations → Meta App.",
  })

  // 2. App-level subscription (callback URL registered for this object)
  if (credsOk) {
    checks.push(await checkAppSubscription(appId, appSecret, verifyToken, object))
  }

  // 3. Page-level subscription
  const ctx = await resolvePageContext(account)
  if (ctx.pageId === null) {
    checks.push({ key: "page_subscription", ok: false, severity: "error", detail: String(ctx.error) })
  } else {
    checks.push(await checkPageSubscription(ctx.pageId, ctx.pageToken, appId))
  }

  // 4. Background pipeline
  checks.push(await queueWorkerCheck())

  // 5. Last inbound message (informational)
  const lastIn = await prisma.message.aggregate({
    where: {
      direction: "in",
      conversation: { channel_account_id: account.id, workspace_id: account.workspace_id },
    },
    _max: { created_at: true },
  })
  const lastAt = lastIn._max.created_at
  checks.push({
    key: "last_inbound",
    ok: true,
    severity: "info",
    detail: lastAt
      ? `Last inbound message received at ${lastAt.toISOString().replace("T", " ").slice(0, 19)} UTC.`
      : "No inbound message has ever been stored for this account.",
  })

  return { ok: checks.every((c) => c.ok || c.severity === "info"), checks }
}

async function checkAppSubscription(
  appId: string,
  appSecret: string,
  verifyToken: string,
  object: MetaObject
): Promise<HealthCheck> {
  const key = "app_subscription"
  const expectedUrl = metaWebhookUrl(verifyToken)
  const bad = (detail: string): HealthCheck => ({ key, ok: false, severity: "error", detail })

  try {
    const res = await graph("GET", `${GRAPH_BASE}/${appId}/subscriptions`, {
      query: { access_token: `${appId}|${appSecret}` },
    })

    if (!res.ok) {
      return bad(
        `Could not read the app webhook subscriptions: ${graphErrorMessage(res.json) ?? "unknown error"}`
      )
    }

    const data = Array.isArray(res.json.data) ? (res.json.data as Json[]) : []
    const entry = data.find((d) => d.object === object)

    if (!entry) {
      return bad(
        `No '${object}' webhook subscription exists on the Meta App — use Re-subscribe to register it.`
      )
    }
    if (entry.active !== true) {
      return bad(`The '${object}' webhook subscription exists but is not active — use Re-subscribe.`)
    }

    const registeredUrl = typeof entry.callback_url === "string" ? entry.callback_url : ""
    if (registeredUrl !== "" && registeredUrl !== expectedUrl) {
      return bad(
        `The registered callback URL (${registeredUrl}) does not match this installation (${expectedUrl}) — use Re-subscribe.`
      )
    }

    const fields = (Array.isArray(entry.fields) ? entry.fields : []).map((f) =>
      f && typeof f === "object" ? String((f as Json).name ?? "") : String(f)
    )
    if (fields.length > 0 && !fields.includes("messages")) {
      return bad(`The '${object}' subscription does not include the 'messages' field — use Re-subscribe.`)
    }

    return {
      key,
      ok: true,
      severity: "error",
      detail: `App '${object}' webhook subscription is active and points to this installation.`,
    }
  } catch (e) {
    return bad(`Could not reach Meta to verify the app subscription: ${(e as Error).message}`)
  }
}

async function checkPageSubscription(
  pageId: string,
  pageToken: string,
  appId: string
): Promise<HealthCheck> {
  const key = "page_subscription"
  const bad = (detail: string): HealthCheck => ({ key, ok: false, severity: "error", detail })

  try {
    const res = await graph("GET", `${GRAPH_BASE}/${encodeURIComponent(pageId)}/subscribed_apps`, {
      bearer: pageToken,
    })

    if (!res.ok) {
      const code = Number((res.json.error as Json | undefined)?.code ?? 0)
      return bad(
        code === 190
          ? "The stored page access token has expired or been invalidated — reconnect the account."
          : `Could not read the page subscriptions: ${graphErrorMessage(res.json) ?? "unknown error"}`
      )
    }

    const apps = Array.isArray(res.json.data) ? (res.json.data as Json[]) : []
    const ours = appId !== "" ? apps.find((a) => String(a.id) === appId) : apps[0]

    if (!ours) {
      return bad(
        `The Facebook Page (${pageId}) is not subscribed to the app — use Re-subscribe. Without this Meta delivers no messages for the page.`
      )
    }

    const fields = Array.isArray(ours.subscribed_fields) ? ours.subscribed_fields.map(String) : []
    if (fields.length > 0 && !fields.includes("messages")) {
      return bad("The page subscription is missing the 'messages' field — use Re-subscribe.")
    }

    return {
      key,
      ok: true,
      severity: "error",
      detail: `Page ${pageId} is subscribed to the app's messaging webhooks.`,
    }
  } catch (e) {
    return bad(`Could not reach Meta to verify the page subscription: ${(e as Error).message}`)
  }
}

/**
 * Laravel inspects the database `jobs` table for stale 'whatsapp' jobs. In this
 * port Messenger/Instagram webhooks are stored inline by the web process, but
 * everything that follows (AI chatbot replies, automations) rides on BullMQ —
 * so the equivalent signal is a job waiting on those queues for over 5 minutes.
 */
/**
 * Shared with the Telegram health check (`telegram-connect.ts`) — the stuck-job
 * threshold and the "start a worker" hint must read the same on every channel.
 */
export async function queueWorkerCheck(): Promise<HealthCheck> {
  const key = "queue_worker"
  try {
    const cutoff = Date.now() - 5 * 60_000
    const inspect = (async () => {
      const stuck: string[] = []
      for (const name of [QUEUES.ai, QUEUES.automation] as const) {
        const [oldest] = await getQueue(name).getJobs(["waiting"], 0, 0, true)
        if (oldest && oldest.timestamp < cutoff) stuck.push(name)
      }
      return stuck
    })()
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("queue backend did not respond")), 4000)
    )
    const stuck = await Promise.race([inspect, timeout])

    if (stuck.length > 0) {
      return {
        key,
        ok: false,
        severity: "warning",
        detail: `Jobs have been waiting in the ${stuck.map((s) => `'${s}'`).join(", ")} queue(s) for over 5 minutes — no worker is consuming them. Start one with: ${WORKER_HINT}`,
      }
    }
    return { key, ok: true, severity: "warning", detail: "No stuck jobs in the background queues." }
  } catch (e) {
    return {
      key,
      ok: true,
      severity: "info",
      detail: `Queue backlog check skipped: ${(e as Error).message}`,
    }
  }
}

// ── Page context ─────────────────────────────────────────────────────────────

interface PageContext {
  pageId: string | null
  pageToken: string
  error: string | null
}

/**
 * Resolve the Facebook Page id + page token to subscribe for this account.
 *
 * Messenger accounts store them directly. Instagram accounts connected by
 * current versions store facebook_page_id; older connects only stored the IG
 * account id, so derive the page from the stored page token via /me and
 * backfill meta_json for next time.
 */
async function resolvePageContext(account: ChannelAccount): Promise<PageContext> {
  const meta = ((account.meta_json ?? {}) as Json) || {}
  const creds = decryptJson<Record<string, string>>(account.credentials) ?? {}

  if (account.channel === "messenger") {
    const pageId = String(meta.page_id ?? "")
    const token = String(creds.page_access_token ?? "")
    if (pageId === "" || token === "") {
      return {
        pageId: null,
        pageToken: "",
        error: "The stored connection is missing the page id or page access token — reconnect the account.",
      }
    }
    return { pageId, pageToken: token, error: null }
  }

  // instagram
  const token = String(creds.access_token ?? "")
  if (token === "") {
    return {
      pageId: null,
      pageToken: "",
      error: "The stored connection has no access token — reconnect the account.",
    }
  }

  const stored = String(meta.facebook_page_id ?? "")
  if (stored !== "") return { pageId: stored, pageToken: token, error: null }

  // Legacy connect: only the IG account id was stored. The stored token is the
  // Page token, so /me resolves to the page itself.
  try {
    const res = await graphGetWithToken("me", token, { fields: "id" })
    const pageId = String(res.json.id ?? "")
    if (res.ok && pageId !== "" && pageId !== String(meta.instagram_page_id ?? "")) {
      await prisma.channelAccount.update({
        where: { id: account.id },
        data: { meta_json: { ...meta, facebook_page_id: pageId } as Prisma.InputJsonValue },
      })
      return { pageId, pageToken: token, error: null }
    }
  } catch {
    /* fall through to the error below */
  }

  return {
    pageId: null,
    pageToken: "",
    error:
      "Could not determine the linked Facebook Page for this Instagram account — reconnect the account to repair it.",
  }
}
