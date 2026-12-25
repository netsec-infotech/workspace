import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"

/**
 * OneSignal push — port of App\Services\OneSignalService +
 * App\Notifications\Channels\OneSignalChannel.
 *
 * Credentials are admin-configurable SystemSetting rows (Admin → Settings,
 * group "push"): `onesignal.app_id` and `onesignal.rest_api_key`, falling back
 * to the ONESIGNAL_APP_ID / ONESIGNAL_REST_API_KEY env vars that Laravel's
 * config/services.php reads. Users are addressed by external id = users.id,
 * which the browser SDK sets via `OneSignal.login(userId)` (see
 * components/notifications/onesignal-init.tsx).
 */

const API_URL = "https://onesignal.com/api/v1/notifications"

export const ONESIGNAL_SETTING_KEYS = {
  appId: "onesignal.app_id",
  restApiKey: "onesignal.rest_api_key",
} as const

export interface OneSignalConfig {
  appId: string
  restApiKey: string
}

const TTL_MS = 30_000
let cached: { at: number; config: OneSignalConfig | null } | null = null

/** Test/admin hook: drop the cached credentials after a settings change. */
export function clearOneSignalCache(): void {
  cached = null
}

export async function resolveOneSignalConfig(): Promise<OneSignalConfig | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.config

  let appId = ""
  let restApiKey = ""
  try {
    const rows = await prisma.systemSetting.findMany({
      where: { key: { in: Object.values(ONESIGNAL_SETTING_KEYS) } },
    })
    const map = new Map(rows.map((r) => [r.key, r.value ?? ""]))
    appId = (map.get(ONESIGNAL_SETTING_KEYS.appId) ?? "").trim()
    restApiKey = (map.get(ONESIGNAL_SETTING_KEYS.restApiKey) ?? "").trim()
    if (restApiKey) {
      try {
        restApiKey = decrypt(restApiKey)
      } catch {
        // Stored in plain text by the generic settings editor — use as-is.
      }
    }
  } catch {
    // No database (install phase) — env fallback only.
  }

  appId = appId || (process.env.ONESIGNAL_APP_ID ?? "").trim()
  restApiKey = restApiKey || (process.env.ONESIGNAL_REST_API_KEY ?? "").trim()

  const config = appId && restApiKey ? { appId, restApiKey } : null
  cached = { at: Date.now(), config }
  return config
}

/** Public half of the config for the browser SDK (HandleInertiaRequests::oneSignalPublicConfig). */
export async function oneSignalPublicConfig(): Promise<{ app_id: string; enabled: boolean }> {
  const config = await resolveOneSignalConfig()
  return { app_id: config?.appId ?? "", enabled: Boolean(config?.appId) }
}

export async function isOneSignalConfigured(): Promise<boolean> {
  return (await resolveOneSignalConfig()) !== null
}

export interface OneSignalMessage {
  title: string
  body: string
  url?: string | null
  /** Collapses repeated notifications for one conversation into a single entry. */
  conversationId?: number | string | null
}

/** Mirrors OneSignalService::sendToUser. Never throws. */
export async function sendOneSignalToUser(
  userId: number | string,
  message: OneSignalMessage
): Promise<void> {
  const config = await resolveOneSignalConfig()
  if (!config) return

  const payload: Record<string, unknown> = {
    app_id: config.appId,
    include_external_user_ids: [String(userId)],
    channel_for_external_user_ids: "push",
    headings: { en: message.title || "Notification" },
    contents: { en: message.body || message.title || "Notification" },
    ios_badgeType: "Increase",
    ios_badgeCount: 1,
  }
  if (message.url) payload.url = message.url
  if (message.conversationId !== null && message.conversationId !== undefined) {
    payload.collapse_id = `conversation-${message.conversationId}`
    payload.web_push_topic = `conversation-${message.conversationId}`
    payload.data = { conversation_id: message.conversationId, url: message.url ?? null }
  }

  await post(config, payload, { user_id: userId })
}

/** Mirrors OneSignalService::sendToUsers. Never throws. */
export async function sendOneSignalToUsers(
  userIds: Array<number | string>,
  message: OneSignalMessage
): Promise<void> {
  if (userIds.length === 0) return
  const config = await resolveOneSignalConfig()
  if (!config) return

  const payload: Record<string, unknown> = {
    app_id: config.appId,
    include_external_user_ids: userIds.map(String),
    channel_for_external_user_ids: "push",
    headings: { en: message.title || "Notification" },
    contents: { en: message.body || message.title || "Notification" },
  }
  if (message.url) payload.url = message.url

  await post(config, payload, { user_ids: userIds })
}

async function post(
  config: OneSignalConfig,
  payload: Record<string, unknown>,
  context: Record<string, unknown>
): Promise<void> {
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.restApiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => "")
      console.warn("[onesignal] notification failed", {
        ...context,
        status: res.status,
        body: body.slice(0, 500),
      })
    }
  } catch (err) {
    console.warn("[onesignal] notification failed", { ...context, error: (err as Error).message })
  }
}
