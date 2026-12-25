/**
 * Trigger-type naming bridge between the two codebases.
 *
 * Laravel stores `automations.trigger_type` with dotted event names
 * (`message.received`, `order.placed`, … — see Builder.jsx TRIGGER_TYPES and
 * DemoDataSeeder); this port stores underscored names (`message_received`,
 * `order_placed`, …). A database imported from Laravel therefore carries dotted
 * values: they must still fire, still open in the builder and still pass
 * validation on save. Everything here is pure so both the server (schemas,
 * engine, routes) and the builder client can share it.
 */

/** Laravel (dotted) → port (underscored). */
export const LARAVEL_TRIGGER_ALIASES: Record<string, string> = {
  "message.received": "message_received",
  "contact.created": "contact_created",
  "contact.tag_added": "tag_added",
  "campaign.sent": "campaign_sent",
  "form.submitted": "form_submitted",
  // Laravel's builder saves "webhook.received" while its listener matches "webhook".
  "webhook.received": "webhook",
  "order.placed": "order_placed",
  "order.fulfilled": "order_fulfilled",
  "order.cancelled": "order_cancelled",
  "cart.abandoned": "cart_abandoned",
  "customer.created": "customer_created",
  "lead.stage_changed": "lead_stage_changed",
  "lead.qualified": "lead_qualified",
  "lead.won": "lead_won",
  "lead.lost": "lead_lost",
}

/** Port (underscored) → Laravel (dotted). */
export const PORT_TO_LARAVEL_TRIGGER: Record<string, string> = Object.fromEntries(
  Object.entries(LARAVEL_TRIGGER_ALIASES).map(([dotted, port]) => [port, dotted])
)

/**
 * Normalise any stored / submitted trigger type to the port's canonical
 * underscored value. Unknown values pass through untouched (validation decides).
 */
export function normalizeTriggerType<T extends string | null | undefined>(value: T): T | string {
  if (value == null) return value
  const key = String(value).trim()
  return LARAVEL_TRIGGER_ALIASES[key] ?? key
}

/** The Laravel spelling of a port trigger type (identity when there is none). */
export function toLaravelTriggerType(value: string): string {
  return PORT_TO_LARAVEL_TRIGGER[value] ?? value
}

/**
 * Every stored spelling that means one of the given port trigger types — used
 * for `WHERE trigger_type IN (…)` so Laravel-imported rows keep firing.
 */
export function triggerTypeVariants(portTypes: readonly string[]): string[] {
  const out = new Set<string>()
  for (const t of portTypes) {
    out.add(t)
    const dotted = PORT_TO_LARAVEL_TRIGGER[t]
    if (dotted) out.add(dotted)
  }
  return [...out]
}

/** Trigger types driven by an inbound message (all honour trigger_config.keywords). */
export const MESSAGE_TRIGGER_TYPES = ["inbound_message", "message_received", "keyword"] as const

export function isMessageTrigger(value: string | null | undefined): boolean {
  return (MESSAGE_TRIGGER_TYPES as readonly string[]).includes(String(normalizeTriggerType(value) ?? ""))
}

export function isWebhookTrigger(value: string | null | undefined): boolean {
  return normalizeTriggerType(value) === "webhook"
}
