/**
 * Plan limit keys — mirrors LIMIT_KEYS / LABELS in Laravel's
 * `Pages/Admin/Plans/PlanLimits.jsx` and `PlanController::defaultLimits()`.
 * `null` (blank input) means unlimited. Enforced by `enforceLimit()` in
 * `src/lib/usage.ts`.
 */
export const PLAN_LIMITS = [
  { key: "users", label: "Users" },
  { key: "storage", label: "Storage (MB)" },
  { key: "whatsapp_accounts", label: "WhatsApp Accounts" },
  { key: "whatsapp_qr_accounts", label: "WhatsApp QR Numbers" },
  { key: "whatsapp_templates", label: "WhatsApp Templates" },
  { key: "whatsapp_messages_per_month", label: "WhatsApp Messages / mo" },
  { key: "campaigns_per_month", label: "Campaigns / mo" },
  { key: "sms_per_month", label: "SMS Messages / mo" },
  { key: "emails_per_month", label: "Emails / mo" },
  { key: "inbox_agents", label: "Inbox Agents" },
  { key: "ai_tokens_per_month", label: "AI Tokens / mo" },
  { key: "knowledge_bases", label: "Knowledge Bases" },
  { key: "chatbots", label: "Chatbots" },
  { key: "social_accounts", label: "Social Accounts" },
  { key: "social_posts_per_month", label: "Social Posts / mo" },
  { key: "lead_credits_per_month", label: "Lead Credits / mo" },
  { key: "automations", label: "Automations" },
  { key: "number_checks_per_month", label: "Number Checks / mo" },
] as const

export type PlanLimitKey = (typeof PLAN_LIMITS)[number]["key"]
export const PLAN_LIMIT_KEYS: readonly PlanLimitKey[] = PLAN_LIMITS.map((l) => l.key)

export type PlanLimitsMap = Record<string, number | null>

/**
 * Merge submitted limits onto the stored JSON instead of replacing it, so keys
 * the form does not know about (older seeds, limits added by other modules) are
 * never wiped by a plan edit. A submitted `null` still means "unlimited".
 */
export function mergePlanLimits(
  existing: unknown,
  submitted: PlanLimitsMap | null | undefined
): PlanLimitsMap | null {
  const base: PlanLimitsMap =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as PlanLimitsMap) }
      : {}
  if (!submitted) return Object.keys(base).length ? base : null
  return { ...base, ...submitted }
}
