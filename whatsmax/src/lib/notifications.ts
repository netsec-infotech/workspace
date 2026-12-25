import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import webpush from "web-push"
import { prisma } from "@/lib/db"
import { sendMail } from "@/lib/mailer"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { broadcast } from "@/lib/pusher"
import { CHANNELS, EVENTS } from "@/lib/pusher.client"
import { env } from "@/lib/env"
import { canonicalType, describeNotification } from "@/lib/notification-types"
import { isOneSignalConfigured, sendOneSignalToUser } from "@/lib/onesignal"

/**
 * User notifications — the Next.js equivalent of Laravel's Notification system
 * (database + broadcast + mail + web push + OneSignal channels).
 *
 * Channel rules, ported from the `via()` of each class in app/Notifications:
 *  - `database` + `broadcast` are ALWAYS delivered (never preference-gated);
 *  - `mail` is sent when the caller supplies `opts.mail` and the user's
 *    `{event}/mail` NotificationPreference is not disabled — except
 *    `new_message`, which never mails (NewMessageNotification::via);
 *  - `web_push` is sent when requested (`opts.push`, default on for
 *    `new_message` and `mention`) and `{event}/web_push` is not disabled;
 *  - OneSignal is sent when configured, per ONESIGNAL_POLICY below.
 * No preference row = enabled (NewMessageNotification::isEnabled).
 *
 * `type` is Laravel's `toArray()['type']` key: new_message, mention,
 * campaign_completed, automation_failed, billing_failed, conversation_assigned,
 * conversation_handover, plan_changed, subscription_started / _renewed /
 * _cancelled / _expired, trial_ending, user_welcome, data_export_ready,
 * support_ticket_reply, … Unknown keys are accepted and treated generically.
 *
 * Data rows use the polymorphic shape the /api/app/notifications reader
 * already queries (notifiable_type "App\Models\User").
 */

export const NOTIFIABLE_TYPE = "App\\Models\\User"

export interface NotifyMailOptions {
  subject: string
  html: string
}

export interface NotifyTemplatedMailOptions {
  /** Email template slug (Admin → Email System), sent via sendTemplatedMail. */
  template: string
  vars?: Record<string, string | number | null | undefined>
  /** Used when the template row is missing or disabled. */
  fallback?: NotifyMailOptions
}

export interface NotifyOptions {
  /** Inline mail, or a templated mail. Preference-gated by `{type}/mail`. */
  mail?: NotifyMailOptions | NotifyTemplatedMailOptions
  /**
   * Send Web Push to the user's PushSubscription rows. The push title/body/url
   * are taken from `data.title`, `data.message` and `data.url`/`data.download_url`
   * (or derived from the Laravel-shaped fields). Defaults to true for
   * `new_message` and `mention`, false otherwise.
   */
  push?: boolean
  /** Force OneSignal on/off, overriding the per-type policy. */
  oneSignal?: boolean
}

/**
 * Per-type OneSignal behaviour, from each Laravel notification's via():
 *  - "always": sent whenever OneSignal is configured;
 *  - "pref":   sent unless the user's `{event}/one_signal` preference is off;
 *  - "never":  database + broadcast only.
 * Types not listed follow `opts.push` (pref-gated).
 */
const ONESIGNAL_POLICY: Record<string, "always" | "pref" | "never"> = {
  new_message: "always",
  conversation_assigned: "always",
  conversation_handover: "always",
  data_export_ready: "always",
  mention: "pref",
  campaign_completed: "pref",
  automation_failed: "pref",
  billing_failed: "pref",
  subscription_started: "pref",
  subscription_cancelled: "pref",
  subscription_expired: "pref",
  trial_ending: "pref",
  plan_changed: "never",
  subscription_renewed: "never",
  user_welcome: "never",
}

/** Types whose web push is on unless the caller opts out (Laravel: WebPushChannel in via()). */
const WEB_PUSH_DEFAULT = new Set(["new_message", "mention"])

/** No preference row = enabled (mirrors NewMessageNotification::isEnabled). */
async function prefEnabled(userId: number, events: string[], channels: string[]): Promise<boolean> {
  const prefs = await prisma.notificationPreference.findMany({
    where: { user_id: userId, event: { in: events }, channel: { in: channels } },
    select: { enabled: true },
  })
  return prefs.every((p) => p.enabled)
}

export async function notifyUsers(
  userIds: number[],
  type: string,
  data: Record<string, unknown>,
  opts?: NotifyOptions
): Promise<void> {
  const ids = [...new Set(userIds)].filter((id) => Number.isInteger(id) && id > 0)
  for (const userId of ids) {
    try {
      await notifyOne(userId, type, data, opts)
    } catch (err) {
      console.error(`[notifications] failed for user ${userId} (${type}):`, err)
    }
  }
}

/** Convenience wrapper for a single recipient. */
export async function notifyUser(
  userId: number,
  type: string,
  data: Record<string, unknown>,
  opts?: NotifyOptions
): Promise<void> {
  await notifyUsers([userId], type, data, opts)
}

async function notifyOne(
  userId: number,
  type: string,
  rawData: Record<string, unknown>,
  opts?: NotifyOptions
): Promise<void> {
  const event = canonicalType(type)
  // Both spellings are checked so a preference saved under either key applies.
  const events = event === type ? [event] : [event, type]
  // Laravel rows carry their type inside `data` too (mobile app + bell read it).
  const data: Record<string, unknown> = { type: event, ...rawData }

  // 1. database — always stored.
  const row = await prisma.notification.create({
    data: {
      id: randomUUID(),
      type,
      notifiable_type: NOTIFIABLE_TYPE,
      notifiable_id: userId,
      data: data as Prisma.InputJsonValue,
    },
  })

  // 2. broadcast — realtime bell update, never preference-gated.
  try {
    await broadcast(CHANNELS.user(userId), EVENTS.notification, {
      id: row.id,
      type: event,
      data,
      created_at: row.created_at.toISOString(),
    })
  } catch (err) {
    console.warn("[notifications] broadcast failed:", (err as Error).message)
  }

  const copy = describeNotification(event, data)

  // 3. mail
  if (opts?.mail && event !== "new_message" && (await prefEnabled(userId, events, ["mail", "email"]))) {
    try {
      await deliverMail(userId, opts.mail)
    } catch (err) {
      console.warn("[notifications] mail failed:", (err as Error).message)
    }
  }

  // 4. web push
  const wantsPush = opts?.push ?? WEB_PUSH_DEFAULT.has(event)
  if (wantsPush && (await prefEnabled(userId, events, ["web_push", "push"]))) {
    try {
      await sendWebPushToUser(userId, {
        title: copy.title,
        body: copy.body,
        url: copy.url ?? undefined,
      })
    } catch (err) {
      console.warn("[notifications] web push failed:", (err as Error).message)
    }
  }

  // 5. OneSignal
  if (await shouldSendOneSignal(userId, event, events, opts)) {
    const conversationId = data.conversation_id
    await sendOneSignalToUser(userId, {
      title: copy.title,
      body: copy.body,
      url: copy.url ? absoluteUrl(copy.url) : null,
      conversationId:
        event === "new_message" &&
        (typeof conversationId === "number" || typeof conversationId === "string")
          ? conversationId
          : null,
    })
  }
}

async function shouldSendOneSignal(
  userId: number,
  event: string,
  events: string[],
  opts?: NotifyOptions
): Promise<boolean> {
  if (opts?.oneSignal === false) return false
  const policy = ONESIGNAL_POLICY[event]
  if (opts?.oneSignal !== true) {
    if (policy === "never") return false
    if (policy === undefined && !opts?.push) return false
  }
  if (!(await isOneSignalConfigured())) return false
  if (policy === "always" || opts?.oneSignal === true) return true
  return prefEnabled(userId, events, ["one_signal"])
}

function absoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  return `${env.appUrl.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`
}

async function deliverMail(
  userId: number,
  mail: NotifyMailOptions | NotifyTemplatedMailOptions
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true },
  })
  if (!user?.email) return

  if ("template" in mail) {
    await sendTemplatedMail(
      mail.template,
      user.email,
      { user_name: user.name, ...(mail.vars ?? {}) },
      mail.fallback
    )
    return
  }
  await sendMail({ to: user.email, subject: mail.subject, html: mail.html })
}

// ── Welcome ──────────────────────────────────────────────────────────────────

/**
 * Port of App\Listeners\SendWelcomeNotification (bound to `Registered`): the
 * `welcome` email template plus the in-app `user_welcome` notification. Call it
 * from every signup path (register, invitation accept, OAuth). Idempotent per
 * user and never throws — a mail failure must not break registration.
 */
export async function sendWelcome(
  userId: number,
  opts: { mail?: boolean } = {}
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    })
    if (!user) return

    const already = await prisma.notification.findFirst({
      where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id, type: "user_welcome" },
      select: { id: true },
    })
    if (already) return

    if (opts.mail !== false) {
      await sendTemplatedMail(
        "welcome",
        user.email,
        { user_name: user.name, login_url: `${env.appUrl}/login` },
        {
          subject: `Welcome to ${env.appName}`,
          html: `<p>Hi ${escapeHtml(user.name)},</p><p>Welcome to ${escapeHtml(env.appName)}! Your account is ready.</p><p><a href="${env.appUrl}/login">Sign in</a></p>`,
        }
      )
    }

    await notifyUsers([user.id], "user_welcome", {
      message: `Welcome to ${env.appName}!`,
      url: "/app",
    })
  } catch (err) {
    console.warn("[notifications] welcome failed:", (err as Error).message)
  }
}

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

// ── Web Push (VAPID) ─────────────────────────────────────────────────────────

/**
 * VAPID keys: SystemSetting `webpush.vapid_public_key` / `webpush.vapid_private_key`
 * (admin-configurable), falling back to the VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
 * env vars that the Laravel config/webpush.php reads.
 */
async function getVapidKeys(): Promise<{ publicKey: string; privateKey: string } | null> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: ["webpush.vapid_public_key", "webpush.vapid_private_key"] } },
  })
  const map = new Map(rows.map((r) => [r.key, r.value ?? ""]))
  const publicKey =
    map.get("webpush.vapid_public_key") || process.env.VAPID_PUBLIC_KEY || ""
  const privateKey =
    map.get("webpush.vapid_private_key") || process.env.VAPID_PRIVATE_KEY || ""
  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey }
}

/** VAPID `subject` must be a mailto: or https: URL. */
function vapidSubject(): string {
  const url = env.appUrl
  return /^https:\/\//i.test(url) ? url : `mailto:no-reply@${hostOf(url)}`
}

function hostOf(url: string): string {
  try {
    const host = new URL(url).hostname
    return host.includes(".") ? host : "example.com"
  } catch {
    return "example.com"
  }
}

async function sendWebPushToUser(
  userId: number,
  payload: { title: string; body: string; url?: string }
): Promise<void> {
  const vapid = await getVapidKeys()
  if (!vapid) return // web push not configured — silent no-op, like WebPushService

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { user_id: userId },
  })
  if (subscriptions.length === 0) return

  const body = JSON.stringify(payload)
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
        },
        body,
        {
          vapidDetails: {
            subject: vapidSubject(),
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
        }
      )
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) {
        // Subscription expired — prune it (mirrors WebPushService::sendToUser).
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {})
      } else {
        console.warn("[notifications] web push send failed:", (err as Error).message)
      }
    }
  }
}
