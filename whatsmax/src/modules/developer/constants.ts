/**
 * Developer-tools constants shared between the API and UI.
 * Mirrors the Laravel app's token ability allow-list and webhook event catalogue.
 */

/**
 * Selectable abilities for personal access tokens — order and wording mirror
 * App\Support\ApiAbilities::all() / ::labels().
 */
export const TOKEN_ABILITIES = [
  "contacts:read",
  "contacts:write",
  "campaigns:read",
  "campaigns:write",
  "messages:write",
  "conversations:read",
  "webhooks:write",
  "ai:read",
  "ai:write",
  "automations:write",
  "social:write",
  "analytics:read",
] as const

export type TokenAbility = (typeof TOKEN_ABILITIES)[number]

/** Human-readable labels (ApiAbilities::labels()) — used by the UI and GET /api/v1/token-scopes. */
export const TOKEN_ABILITY_LABELS: Record<TokenAbility, string> = {
  "contacts:read": "Read contacts & segments",
  "contacts:write": "Create & update contacts and segments",
  "campaigns:read": "Read campaigns and recipient stats",
  "campaigns:write": "Create, launch, and pause campaigns",
  "messages:write": "Send outbound messages (WhatsApp / SMS / Email)",
  "conversations:read": "Read inbox conversations and message threads",
  "webhooks:write": "Register and remove outbound webhook endpoints",
  "ai:read": "Read AI chatbots and knowledge bases",
  "ai:write": "Invoke chatbots and manage knowledge base documents",
  "automations:write": "Trigger automations for a contact",
  "social:write": "Schedule social media posts",
  "analytics:read": "Read analytics and reporting metrics",
}

/** True for `*` or any ability in the allow-list (TokenController: `in:*,<list>`). */
export function isValidAbility(value: unknown): value is TokenAbility | "*" {
  return value === "*" || (TOKEN_ABILITIES as readonly unknown[]).includes(value)
}

/**
 * The ONE outbound-webhook event catalogue, shared by the UI, the app API and
 * /api/v1/webhooks. These are exactly the events the platform delivers
 * (App\Listeners\DispatchOutboundWebhookListener); `test.ping` is only ever
 * sent by the "Send test" action and is not subscribable.
 */
export const WEBHOOK_EVENTS = ["contact.created", "message.received", "campaign.completed"] as const

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

export const WEBHOOK_TEST_EVENT = "test.ping"

export const WEBHOOK_EVENT_LABELS: Record<WebhookEvent, string> = {
  "contact.created": "A contact was created",
  "message.received": "An inbound message was received",
  "campaign.completed": "A campaign finished sending",
}

/**
 * Events Laravel's v1 API accepted on create but never delivered
 * (OutboundWebhookApiController::ALLOWED_EVENTS). Still accepted on input so
 * existing integrations do not start failing with 422, and preserved on
 * endpoints that already carry them.
 */
export const LEGACY_WEBHOOK_EVENTS = [
  "contact.updated",
  "message.sent",
  "message.status",
  "automation.run.completed",
] as const

export function isAcceptedWebhookEvent(value: unknown): boolean {
  return (
    (WEBHOOK_EVENTS as readonly unknown[]).includes(value) ||
    (LEGACY_WEBHOOK_EVENTS as readonly unknown[]).includes(value)
  )
}

/** Tokens are stored against the User polymorphic relation, matching Sanctum. */
export const TOKENABLE_TYPE = "App\\Models\\User"

/** Media library scoping — Media has no workspace_id, so we use the polymorph. */
export const MEDIA_MEDIABLE_TYPE = "workspace"
export const MEDIA_COLLECTION = "library"

/** Allow-list of safe upload mime types (no HTML/SVG/scripts → avoids stored XSS). */
export const ALLOWED_MEDIA_MIMES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "text/plain",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]

/** Max upload size: 50 MB (matches the Laravel `max:51200` rule). */
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024
