/**
 * SMS provider catalogue — port of SmsProviderController::PROVIDERS / FIELDS /
 * LABELS. The `key`s are the exact credential keys each driver in
 * sms-driver.ts reads (and that SmsDriverManager::build() passes on the
 * Laravel side), so the gateway screen can never drift from the drivers again.
 *
 * Pure module (no DB / env) — safe to import from client components and tests.
 */

export const SMS_PROVIDERS = [
  "twilio",
  "nexmo",
  "messagebird",
  "plivo",
  "telnyx",
  "infobip",
  "clicksend",
  "smsbd",
  "reve",
  "bulksmsbd",
  "sms_dot_bd",
  "mimsms",
  "fast2sms",
  "msg91",
  "amazon_sns",
] as const

export type SmsProviderName = (typeof SMS_PROVIDERS)[number]

export interface SmsProviderField {
  key: string
  label: string
  type: "text" | "password"
  required: boolean
}

export const SMS_PROVIDER_FIELDS: Record<SmsProviderName, SmsProviderField[]> = {
  twilio: [
    { key: "account_sid", label: "Account SID", type: "text", required: true },
    { key: "auth_token", label: "Auth Token", type: "password", required: true },
    { key: "from_number", label: "From Number", type: "text", required: false },
  ],
  nexmo: [
    { key: "api_key", label: "API Key", type: "text", required: true },
    { key: "api_secret", label: "API Secret", type: "password", required: true },
    { key: "from", label: "From Name", type: "text", required: false },
  ],
  messagebird: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "originator", label: "Originator", type: "text", required: false },
  ],
  plivo: [
    { key: "auth_id", label: "Auth ID", type: "text", required: true },
    { key: "auth_token", label: "Auth Token", type: "password", required: true },
    { key: "from", label: "From (Sender/Number)", type: "text", required: false },
  ],
  telnyx: [
    { key: "api_key", label: "API Key (V2)", type: "password", required: true },
    { key: "from", label: "From Number", type: "text", required: false },
    { key: "messaging_profile_id", label: "Messaging Profile ID", type: "text", required: false },
  ],
  infobip: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "base_url", label: "Base URL (e.g. xyz.api.infobip.com)", type: "text", required: true },
    { key: "from", label: "Sender", type: "text", required: false },
  ],
  clicksend: [
    { key: "username", label: "Username", type: "text", required: true },
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "from", label: "From", type: "text", required: false },
  ],
  smsbd: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "sender", label: "Sender ID", type: "text", required: false },
  ],
  reve: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "api_secret", label: "API Secret", type: "password", required: true },
    { key: "mask", label: "Sender Mask", type: "text", required: false },
  ],
  bulksmsbd: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "sender_id", label: "Sender ID", type: "text", required: false },
  ],
  sms_dot_bd: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "sender_id", label: "Sender ID", type: "text", required: false },
  ],
  mimsms: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "sender_id", label: "Sender ID", type: "text", required: false },
  ],
  fast2sms: [
    { key: "api_key", label: "API Key", type: "password", required: true },
    { key: "sender_id", label: "Sender ID", type: "text", required: false },
    { key: "route", label: "Route (q / dlt)", type: "text", required: false },
  ],
  msg91: [
    { key: "auth_key", label: "Auth Key", type: "password", required: true },
    { key: "sender_id", label: "Sender ID (6 chars)", type: "text", required: false },
    {
      key: "route",
      label: "Route (4 = Transactional / 1 = Promotional)",
      type: "text",
      required: false,
    },
    { key: "dlt_te_id", label: "DLT Template ID (India only)", type: "text", required: false },
  ],
  amazon_sns: [
    { key: "access_key", label: "AWS Access Key ID", type: "text", required: true },
    { key: "secret_key", label: "AWS Secret Access Key", type: "password", required: true },
    { key: "region", label: "AWS Region", type: "text", required: true },
    { key: "sender_id", label: "Sender ID", type: "text", required: false },
    {
      key: "sms_type",
      label: "SMS Type (Transactional / Promotional)",
      type: "text",
      required: false,
    },
  ],
}

export const SMS_PROVIDER_LABELS: Record<SmsProviderName, string> = {
  twilio: "Twilio",
  nexmo: "Vonage / Nexmo",
  messagebird: "MessageBird",
  plivo: "Plivo",
  telnyx: "Telnyx",
  infobip: "Infobip",
  clicksend: "ClickSend",
  smsbd: "SMSBD",
  reve: "REVE SMS",
  bulksmsbd: "BulkSMS BD",
  sms_dot_bd: "SMS.BD (sms.net.bd)",
  mimsms: "MimSMS",
  fast2sms: "Fast2SMS",
  msg91: "MSG91",
  amazon_sns: "Amazon SNS",
}

export function isSmsProvider(value: string): value is SmsProviderName {
  return (SMS_PROVIDERS as readonly string[]).includes(value)
}

export const CREDENTIAL_MASK = "••••••••••••"

/** A value the UI echoed back from a masked field — SmsProviderController: /^•+/. */
export function isMaskedValue(value: unknown): boolean {
  return typeof value === "string" && /^•+/.test(value)
}

/** SmsProviderController::mask() — never expose stored credential values. */
export function maskCredentials(creds: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(creds)) {
    out[k] = v === "" || v == null ? "" : CREDENTIAL_MASK
  }
  return out
}

/**
 * SmsProviderController::update() merge: blank / null / masked incoming values
 * keep the stored credential; anything else replaces it. Keys that are not part
 * of the provider's FIELDS are dropped (Laravel only validates — and therefore
 * only receives — the declared keys).
 */
export function mergeCredentials(
  provider: SmsProviderName,
  existing: Record<string, string>,
  incoming: Record<string, unknown>
): Record<string, string> {
  const allowed = new Set(SMS_PROVIDER_FIELDS[provider].map((f) => f.key))
  const merged: Record<string, string> = { ...existing }
  for (const [k, v] of Object.entries(incoming)) {
    if (!allowed.has(k)) continue
    if (v === null || v === undefined || v === "" || isMaskedValue(v)) continue
    merged[k] = String(v)
  }
  return merged
}

/** `configured` flag — Laravel: row exists && !empty(credentials). */
export function hasCredentials(creds: Record<string, unknown> | null | undefined): boolean {
  return !!creds && Object.keys(creds).length > 0
}
