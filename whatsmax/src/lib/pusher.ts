import Pusher from "pusher"
import { env } from "@/lib/env"
import { CHANNELS } from "@/lib/pusher.client"
import { isDemo, maskContact, maskMessage, maskName, maskText } from "@/lib/demo"

/**
 * Server-side Pusher client for realtime broadcasts (inbox messages, status
 * updates). Guarded: if Pusher isn't configured, broadcasts become no-ops so
 * the app works fine without realtime in dev.
 *
 * Credentials come from the admin Realtime screen (SystemSetting rows in group
 * "pusher", with the secret encrypted), falling back to the PUSHER_* env vars —
 * the same precedence Laravel's PusherSettingsController establishes. Without
 * this the admin screen would save settings nothing reads.
 */

export interface PusherCredentials {
  appId: string
  key: string
  secret: string
  cluster: string
}

let cached: { creds: PusherCredentials | null; at: number } | null = null
const TTL_MS = 30_000

/** Drop the cached credentials so an admin's save takes effect immediately. */
export function resetPusherCache(): void {
  cached = null
  client = null
}

function envCredentials(): PusherCredentials | null {
  if (!env.pusher.enabled) return null
  return {
    appId: env.pusher.appId,
    key: env.pusher.key,
    secret: env.pusher.secret,
    cluster: env.pusher.cluster,
  }
}

/**
 * Resolve credentials, preferring the database rows. Imported lazily so this
 * module still loads in contexts with no database.
 */
export async function resolvePusherCredentials(): Promise<PusherCredentials | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.creds

  let creds: PusherCredentials | null = null
  try {
    const { prisma } = await import("@/lib/db")
    const { decrypt } = await import("@/lib/crypto")
    const rows = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "pusher_app_id",
            "pusher_app_key",
            "pusher_app_secret",
            "pusher_app_cluster",
            "pusher_enabled",
          ],
        },
      },
    })
    const map = new Map(rows.map((r) => [r.key, r.value ?? ""]))

    const appId = map.get("pusher_app_id") ?? ""
    const key = map.get("pusher_app_key") ?? ""
    const rawSecret = map.get("pusher_app_secret") ?? ""
    // A disabled toggle turns realtime off even with credentials present.
    const disabled = map.get("pusher_enabled") === "false"

    if (appId && key && rawSecret && !disabled) {
      let secret = rawSecret
      try {
        secret = decrypt(rawSecret)
      } catch {
        // Stored before encryption was introduced — use it as-is.
      }
      creds = { appId, key, secret, cluster: map.get("pusher_app_cluster") || "mt1" }
    }
  } catch {
    creds = null
  }

  creds ??= envCredentials()
  cached = { creds, at: Date.now() }
  return creds
}

let client: Pusher | null = null

async function getPusher(): Promise<Pusher | null> {
  const creds = await resolvePusherCredentials()
  if (!creds) return null
  if (!client) {
    client = new Pusher({ ...creds, useTLS: true })
  }
  return client
}

/** Pusher rejects event bodies over 10 KB — keep a safety margin. */
const MAX_EVENT_BYTES = 9_000

async function trigger(p: Pusher, channel: string, event: string, payload: unknown) {
  let data = payload
  try {
    if (
      data &&
      typeof data === "object" &&
      "payload" in (data as Record<string, unknown>) &&
      Buffer.byteLength(JSON.stringify(data)) > MAX_EVENT_BYTES
    ) {
      // Oversized message payload (big template / interactive body): drop the
      // heavy field instead of losing the whole event — the thread reloads it.
      data = { ...(data as Record<string, unknown>), payload: null, payload_truncated: true }
    }
    await p.trigger(channel, event, data)
  } catch (err) {
    console.warn("[pusher] broadcast failed:", (err as Error).message)
  }
}

/** Send exactly one event on one channel — no enrichment, no Laravel mirror. */
export async function broadcastRaw(
  channel: string,
  event: string,
  payload: unknown
): Promise<void> {
  const p = await getPusher()
  if (!p) return
  await trigger(p, channel, event, payload)
}

/**
 * Web event name → Laravel `broadcastAs()` name. The Flutter agent app
 * (Chat-Agent-App/lib/src/core/realtime/realtime_service.dart) subscribes to
 * Laravel's channels — `private-conversation.{numeric id}` and
 * `private-workspace.{id}` — and listens for these event names, so every
 * conversation-scoped web broadcast is mirrored there.
 */
const LARAVEL_EVENTS: Record<string, string> = {
  "message.received": "MessageReceived",
  "message.sent": "MessageSent",
  "message.status": "MessageStatusUpdated",
  typing: "TypingChanged",
}
const MESSAGE_EVENTS = new Set(["message.received", "message.sent"])
const WEB_CONVERSATION_PREFIX = "private-conversation."

type Json = Record<string, unknown>

const conversationRefCache = new Map<string, { id: number; workspace_id: number }>()

async function conversationRef(uuid: string) {
  const hit = conversationRefCache.get(uuid)
  if (hit) return hit
  try {
    const { prisma } = await import("@/lib/db")
    const row = await prisma.conversation.findFirst({
      where: { uuid },
      select: { id: true, workspace_id: true },
    })
    if (!row) return null
    if (conversationRefCache.size > 2000) conversationRefCache.clear()
    conversationRefCache.set(uuid, row)
    return row
  } catch {
    return null
  }
}

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  return typeof value === "string" ? value : null
}

/**
 * MessageSent / MessageReceived carry `payload`, `channel` and `created_at` in
 * Laravel (Events/MessageSent.php::broadcastWith). Emit sites that only send
 * the thin row get the missing fields filled in from the database so a second
 * agent watching the thread sees media / templates without a reload.
 */
async function enrichMessageEvent(data: Json): Promise<Json> {
  const id = Number(data.id)
  if (!Number.isInteger(id) || id <= 0) return data
  if (data.payload !== undefined && data.channel !== undefined && data.created_at !== undefined) {
    return data
  }
  try {
    const { prisma } = await import("@/lib/db")
    const row = await prisma.message.findUnique({
      where: { id },
      select: { payload: true, channel: true, created_at: true, conversation_id: true },
    })
    if (!row) return data
    return {
      ...data,
      conversation_id: data.conversation_id ?? row.conversation_id,
      channel: data.channel ?? row.channel,
      payload: data.payload !== undefined ? data.payload : (row.payload ?? null),
      created_at: data.created_at ?? row.created_at.toISOString(),
    }
  } catch {
    return data
  }
}

/** Shape a web payload the way the matching Laravel event's broadcastWith() does. */
function laravelPayload(event: string, data: Json, conversationId: number): Json {
  if (event === "typing") {
    const user = (data.user ?? {}) as Json
    return {
      user_id: data.user_id ?? user.id ?? null,
      user_name: data.user_name ?? user.name ?? null,
      is_typing: Boolean(data.is_typing),
    }
  }
  if (event === "message.status") {
    return {
      id: data.id,
      conversation_id: conversationId,
      status: data.status,
      provider_message_id: data.provider_message_id ?? null,
    }
  }
  return {
    id: data.id,
    conversation_id: conversationId,
    direction: data.direction,
    channel: data.channel ?? null,
    type: data.type,
    body: data.body ?? null,
    payload: data.payload ?? null,
    status: data.status,
    sent_at: iso(data.sent_at),
    created_at: iso(data.created_at),
  }
}

/**
 * Mask the PII-carrying keys of a realtime payload when demo mode is on. The
 * key names are the ones the broadcasters above emit: message bodies, contact
 * labels and the sidebar preview line.
 */
function maskBroadcastPayload(data: Json): Json {
  if (!isDemo()) return data
  const out: Json = { ...data }
  for (const key of ["body", "preview", "last_message_body"]) {
    if (typeof out[key] === "string") out[key] = maskText(out[key] as string)
  }
  for (const key of ["contactName", "contact_name", "name"]) {
    if (typeof out[key] === "string") out[key] = maskName(out[key] as string)
  }
  if (out.contact && typeof out.contact === "object" && !Array.isArray(out.contact)) {
    out.contact = maskContact(out.contact as Record<string, unknown>) as Json[string]
  }
  if (out.message && typeof out.message === "object" && !Array.isArray(out.message)) {
    out.message = maskMessage(out.message as Record<string, unknown>) as Json[string]
  }
  return out
}

export async function broadcast(
  channel: string,
  event: string,
  payload: unknown
): Promise<void> {
  const p = await getPusher()
  if (!p) return

  let data = payload
  const isObject = !!data && typeof data === "object" && !Array.isArray(data)
  if (isObject && MESSAGE_EVENTS.has(event)) {
    data = await enrichMessageEvent(data as Json)
  }
  // Demo mode: a live channel keeps receiving messages (webhooks are never
  // blocked), so the realtime payload is the one path PII could still reach the
  // browser by. Laravel masked it in the model's toArray(); the port masks here,
  // the single point every broadcast passes through.
  if (isObject) data = maskBroadcastPayload(data as Json)
  await trigger(p, channel, event, data)

  // Mirror onto Laravel's channel ids + event names for the mobile app.
  const laravelEvent = LARAVEL_EVENTS[event]
  if (!laravelEvent || !isObject || !channel.startsWith(WEB_CONVERSATION_PREFIX)) return
  const key = channel.slice(WEB_CONVERSATION_PREFIX.length)
  if (/^\d+$/.test(key)) return // already a Laravel (numeric) channel
  const ref = await conversationRef(key)
  if (!ref) return

  const mirrored = laravelPayload(event, data as Json, ref.id)
  await trigger(p, CHANNELS.laravelConversation(ref.id), laravelEvent, mirrored)
  // TypingChanged is conversation-only in Laravel; the message events also go
  // to the workspace channel (drives the live list, sounds and unread badges).
  if (event !== "typing") {
    await trigger(p, CHANNELS.workspace(ref.workspace_id), laravelEvent, {
      ...mirrored,
      conversation_uuid: key,
    })
  }
}

/**
 * ConversationAssigned (Events/ConversationAssigned.php): workspace +
 * conversation channels, Laravel names — consumed by the mobile app; the web
 * client keeps using `conversation.updated`.
 */
export async function broadcastConversationAssigned(
  conversation: { id: number; uuid: string; workspace_id: number },
  assignee: { id: number; name: string } | null
): Promise<void> {
  const p = await getPusher()
  if (!p) return
  const data = {
    conversation_id: conversation.id,
    conversation_uuid: conversation.uuid,
    assigned_to: assignee ? { id: assignee.id, name: assignee.name } : null,
  }
  await trigger(p, CHANNELS.workspace(conversation.workspace_id), "ConversationAssigned", data)
  await trigger(p, CHANNELS.laravelConversation(conversation.id), "ConversationAssigned", data)
  await trigger(p, CHANNELS.conversation(conversation.uuid), "conversation.updated", data)
}

/**
 * Browser-safe realtime config (key + cluster only — never the secret). The
 * equivalent of HandleInertiaRequests sharing `pusher {key, cluster, enabled}`:
 * admin-saved settings first, env fallback, `pusher_enabled=false` honoured.
 */
export interface RealtimeClientConfig {
  enabled: boolean
  key: string | null
  cluster: string
}

export async function getRealtimeClientConfig(): Promise<RealtimeClientConfig> {
  const creds = await resolvePusherCredentials()
  if (!creds) return { enabled: false, key: null, cluster: "mt1" }
  return { enabled: true, key: creds.key, cluster: creds.cluster || "mt1" }
}

/** Authorize a private channel subscription (used by /api/broadcasting/auth). */
export async function authorizeChannel(
  socketId: string,
  channel: string,
  userData?: { user_id: string; user_info?: Record<string, unknown> }
) {
  const p = await getPusher()
  if (!p) return null
  if (channel.startsWith("presence-") && userData) {
    return p.authorizeChannel(socketId, channel, userData)
  }
  return p.authorizeChannel(socketId, channel)
}

export { CHANNELS, EVENTS } from "@/lib/pusher.client"
