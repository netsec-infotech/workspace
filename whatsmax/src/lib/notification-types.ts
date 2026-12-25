/**
 * Notification type catalogue — client-safe (no server imports). Shared by
 * `src/lib/notifications.ts` (push/OneSignal copy), the topbar bell, the realtime
 * toast and the notifications page so every surface titles a row the same way.
 *
 * Type keys are Laravel's `toArray()['type']` values (app/Notifications/*).
 */

/** Events with user-editable preferences — Settings/Notifications.jsx EVENTS. */
export const PREFERENCE_EVENTS = [
  "new_message",
  "mention",
  "campaign_completed",
  "automation_failed",
  "billing_failed",
] as const
export type PreferenceEvent = (typeof PREFERENCE_EVENTS)[number]

/** Channels the preference API accepts — NotificationController@updatePreferences `in:mail,web_push`. */
export const PREFERENCE_CHANNELS = ["mail", "web_push"] as const
export type PreferenceChannel = (typeof PREFERENCE_CHANNELS)[number]

/** `new_message/mail` is deliberately not offered (an email per inbound message is too noisy). */
export function preferenceAvailable(event: string, channel: string): boolean {
  return !(event === "new_message" && channel === "mail")
}

export const PREFERENCE_EVENT_LABELS: Record<PreferenceEvent, { label: string; hint: string }> = {
  new_message: {
    label: "New message",
    hint: "A contact sends a message to one of your channels.",
  },
  mention: {
    label: "Mentions",
    hint: "A teammate @mentions you in a conversation note.",
  },
  campaign_completed: {
    label: "Campaign completed",
    hint: "A broadcast campaign finishes sending.",
  },
  automation_failed: {
    label: "Automation failed",
    hint: "An automation run stops with an error.",
  },
  billing_failed: {
    label: "Payment failed",
    hint: "A subscription payment could not be charged.",
  },
}

/** Aliases emitted by older port code → Laravel's canonical key. */
const TYPE_ALIASES: Record<string, string> = {
  handover: "conversation_handover",
  workspace_export_ready: "data_export_ready",
  billing_payment_failed: "billing_failed",
  mentioned_in_note: "mention",
}

export function canonicalType(type: string | null | undefined): string {
  const key = String(type ?? "").trim()
  return TYPE_ALIASES[key] ?? key
}

const TITLES: Record<string, string> = {
  new_message: "New message",
  mention: "You were mentioned",
  conversation_assigned: "Conversation assigned to you",
  conversation_handover: "AI handover — action needed",
  campaign_completed: "Campaign completed",
  automation_failed: "Automation failed",
  billing_failed: "Payment failed — action required",
  plan_changed: "Plan changed",
  subscription_started: "Subscription activated",
  subscription_renewed: "Subscription renewed",
  subscription_cancelled: "Subscription cancelled",
  subscription_expired: "Subscription expired",
  trial_ending: "Trial ending soon",
  user_welcome: "Welcome",
  data_export_ready: "Export ready",
  support_ticket_reply: "New support reply",
  support_reply: "New support reply",
  support_ticket_status_changed: "Support ticket updated",
}

type Data = Record<string, unknown> | null | undefined

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : ""
}

function humanize(type: string): string {
  const text = type.replace(/[_.-]+/g, " ").trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Notification"
}

export interface NotificationCopy {
  title: string
  body: string
  url: string | null
}

/**
 * Title / body / url for a notification row or broadcast. An explicit
 * `data.title` / `data.message` (port-shaped rows) wins; otherwise the copy is
 * derived from the Laravel-shaped fields (`snippet`, `name`, `automation`, …).
 */
export function describeNotification(type: string | null | undefined, data: Data): NotificationCopy {
  const d = (data ?? {}) as Record<string, unknown>
  const key = canonicalType(type || str(d.type))

  const title = str(d.title) || TITLES[key] || humanize(key)

  let body = str(d.message) || str(d.snippet) || str(d.body)
  if (!body) {
    switch (key) {
      case "new_message":
        body = str(d.contact_name) || "A contact sent a message"
        break
      case "mention":
        body = str(d.mentioned_by) ? `${str(d.mentioned_by)} mentioned you in a note` : ""
        break
      case "conversation_assigned":
        body = `${str(d.assigned_by) || "Someone"} assigned a conversation with ${str(d.contact_name) || "a contact"}`
        break
      case "conversation_handover":
        body = `Conversation with ${str(d.contact_name) || "a contact"} needs human attention`
        break
      case "campaign_completed":
        body = `"${str(d.name) || "Campaign"}" — Sent: ${str(d.sent) || "0"}, Failed: ${str(d.failed) || "0"}`
        break
      case "automation_failed":
        body = `"${str(d.automation) || "Unknown"}" — ${str(d.error) || "run failed"}`
        break
      case "billing_failed":
        body = `${str(d.amount)} ${str(d.currency)} could not be charged`.trim()
        break
      case "data_export_ready":
        body = "Your workspace data export is ready to download"
        break
      default:
        body = str(d.name) || str(d.automation) || str(d.error) || str(d.contact_name)
    }
  }

  const url = str(d.url) || str(d.download_url) || null
  return { title, body, url }
}
