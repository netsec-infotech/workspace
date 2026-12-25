/**
 * Payment-gateway catalog + credential field definitions.
 * Mirrors the Laravel `config/billing.php` gateway list and the credential
 * keys each gateway driver consumes. Shared between the admin API (validation,
 * masking) and the admin UI (dynamic credential forms).
 */

export type CredentialField = {
  /**
   * Storage key inside the `test` / `live` credential set. These are the keys
   * the billing gateway classes read (Laravel's publishable_key / secret_key /
   * webhook_secret trio, plus Paymob's `iframe_id`).
   */
  key: string
  label: string
  /** "password" fields are masked on read and skipped on save when masked. */
  secret?: boolean
  /** What this field holds for this gateway (PaymentGateways/Index.jsx GATEWAY_HINTS). */
  hint?: string
}

export type GatewayDef = {
  gateway: string
  name: string
  /** Credential keys stored (encrypted) per mode in PaymentGatewayConfig.credentials. */
  fields: CredentialField[]
  /** Gateway-level guidance shown under the credential form. */
  note?: string
}

/** The placeholder shown for a stored secret — never the real value. */
export const MASK = "••••••••"

/** True when a value is a mask placeholder (so it must not overwrite a secret). */
export function isMasked(v: unknown): boolean {
  return typeof v === "string" && /^•+$/.test(v)
}

const GENERIC_NOTE =
  "Test and live credentials are stored separately (encrypted). The Test mode switch decides which set is used."

export const GATEWAYS: GatewayDef[] = [
  {
    gateway: "stripe",
    name: "Stripe",
    fields: [
      { key: "publishable_key", label: "Publishable key", hint: "pk_test_… / pk_live_…" },
      { key: "secret_key", label: "Secret key", secret: true, hint: "sk_test_… / sk_live_…" },
      {
        key: "webhook_secret",
        label: "Webhook signing secret",
        secret: true,
        hint: "whsec_… from Stripe Dashboard → Developers → Webhooks.",
      },
    ],
    note: GENERIC_NOTE,
  },
  {
    gateway: "paypal",
    name: "PayPal",
    fields: [
      { key: "publishable_key", label: "Client ID", hint: "REST app Client ID." },
      { key: "secret_key", label: "Client secret", secret: true, hint: "REST app Secret." },
      {
        key: "webhook_secret",
        label: "Webhook ID",
        hint: "The Webhook ID PayPal shows after you add the endpoint — used to verify signatures.",
      },
    ],
    note: "PayPal uses native Billing Plans + Subscriptions (auto-renewing). Toggle Test mode for the sandbox.",
  },
  {
    gateway: "paddle",
    name: "Paddle",
    fields: [
      { key: "secret_key", label: "API key", secret: true, hint: "Paddle Billing API key." },
      {
        key: "webhook_secret",
        label: "Webhook secret",
        secret: true,
        hint: "Secret key of the notification destination (verifies Paddle-Signature).",
      },
    ],
    note: "Paddle Billing subscriptions (auto-renewing). Toggle Test mode for the sandbox environment.",
  },
  {
    gateway: "razorpay",
    name: "Razorpay",
    fields: [
      { key: "publishable_key", label: "Key ID", hint: "Razorpay Key ID (rzp_test_… / rzp_live_…)." },
      { key: "secret_key", label: "Key secret", secret: true, hint: "Razorpay Key Secret." },
      {
        key: "webhook_secret",
        label: "Webhook secret",
        secret: true,
        hint: "Webhook secret set in Razorpay Dashboard → Webhooks.",
      },
    ],
    note: "Razorpay uses native Subscriptions (auto-renewing).",
  },
  {
    gateway: "cashfree",
    name: "Cashfree",
    fields: [
      { key: "publishable_key", label: "App ID", hint: "Cashfree App ID (x-client-id)." },
      {
        key: "secret_key",
        label: "Secret key",
        secret: true,
        hint: "Cashfree Secret Key (x-client-secret). Also used to verify webhook signatures.",
      },
    ],
    note: "Cashfree uses native Subscriptions (auto-renewing) via its JS SDK. No separate webhook secret is needed.",
  },
  {
    gateway: "tap",
    name: "Tap",
    fields: [
      {
        key: "secret_key",
        label: "Secret key",
        secret: true,
        hint: "Tap Secret API Key (sk_test_… / sk_live_…). Also verifies the webhook hashstring.",
      },
    ],
    note: "Tap has no hosted auto-renew; renewals are merchant-initiated against the saved card by the billing scheduler. Only the Secret Key is needed.",
  },
  {
    gateway: "paystack",
    name: "Paystack",
    fields: [
      { key: "publishable_key", label: "Public key", hint: "pk_test_… / pk_live_…" },
      {
        key: "secret_key",
        label: "Secret key",
        secret: true,
        hint: "sk_test_… / sk_live_…. Also verifies the x-paystack-signature header.",
      },
    ],
    note: "Paystack uses native Plans + Subscriptions (auto-renewing).",
  },
  {
    gateway: "xendit",
    name: "Xendit",
    fields: [
      { key: "secret_key", label: "Secret API key", secret: true, hint: "xnd_development_… / xnd_production_…" },
      {
        key: "webhook_secret",
        label: "Webhook verification token",
        secret: true,
        hint: "Callback verification token from Xendit Dashboard → Webhooks (x-callback-token header).",
      },
    ],
    note: "Xendit uses Recurring Plans (auto-renewing).",
  },
  {
    gateway: "paymob",
    name: "Paymob",
    fields: [
      { key: "secret_key", label: "API key", secret: true, hint: "Paymob API key (Settings → Account info)." },
      {
        key: "webhook_secret",
        label: "HMAC secret",
        secret: true,
        hint: "HMAC secret used to verify transaction callbacks.",
      },
      { key: "publishable_key", label: "Integration ID", hint: "Numeric card payment integration ID." },
      { key: "iframe_id", label: "iFrame ID", hint: "ID of the hosted card iFrame." },
    ],
    note: "Paymob has no hosted auto-renew; renewals are merchant-initiated against the saved card token by the billing scheduler.",
  },
  {
    gateway: "myfatoorah",
    name: "MyFatoorah",
    fields: [
      { key: "secret_key", label: "API key", secret: true, hint: "MyFatoorah API token." },
    ],
    note: "MyFatoorah renewals are merchant-initiated against the saved card token by the billing scheduler. Toggle Test mode for the sandbox.",
  },
  {
    gateway: "mollie",
    name: "Mollie",
    fields: [
      {
        key: "secret_key",
        label: "API key",
        secret: true,
        hint: "Mollie API Key (test_… / live_…). The prefix selects test or live mode.",
      },
    ],
    note: "Mollie uses native Customers + Subscriptions (auto-renewing). Webhooks are verified by re-fetching the payment from the API.",
  },
  {
    gateway: "square",
    name: "Square",
    fields: [
      { key: "secret_key", label: "Access token", secret: true, hint: "Square Access Token (sandbox or production)." },
      { key: "publishable_key", label: "Location ID", hint: "Square Location ID (Dashboard → Locations)." },
      {
        key: "webhook_secret",
        label: "Webhook signature key",
        secret: true,
        hint: "Square Webhook Signature Key (Dashboard → Webhooks).",
      },
    ],
    note: "Square uses native Catalog + Subscriptions billed via emailed invoices (auto-renewing). Toggle Test mode for the sandbox.",
  },
  {
    gateway: "mercadopago",
    name: "Mercado Pago",
    fields: [
      { key: "secret_key", label: "Access token", secret: true, hint: "Mercado Pago Access Token (TEST-… / APP_USR-…)." },
      {
        key: "webhook_secret",
        label: "Webhook secret",
        secret: true,
        hint: "Optional signing secret from Dashboard → Webhooks (verifies the x-signature header).",
      },
    ],
    note: "Mercado Pago uses native Preapproval subscriptions (auto-renewing). Only the Access Token is required.",
  },
  {
    gateway: "iyzico",
    name: "iyzico",
    fields: [
      { key: "publishable_key", label: "API key", secret: true, hint: "iyzico API Key (Settings → Merchant Settings)." },
      {
        key: "secret_key",
        label: "Secret key",
        secret: true,
        hint: "iyzico Secret Key. Signs every API call and verifies webhooks.",
      },
      // Not present in the webhook payload, so it has to be stored to verify
      // X-IYZ-SIGNATURE-V3.
      {
        key: "webhook_secret",
        label: "Merchant ID",
        hint: "Your iyzico Merchant ID — not a secret. Required to verify the X-IYZ-SIGNATURE-V3 header.",
      },
    ],
    note: "iyzico uses native Subscriptions (auto-renewing) and supports TRY, USD and EUR only. Toggle Test mode for the sandbox.",
  },
]

export const GATEWAY_KEYS = GATEWAYS.map((g) => g.gateway)

export function gatewayDef(gateway: string): GatewayDef | undefined {
  return GATEWAYS.find((g) => g.gateway === gateway)
}
