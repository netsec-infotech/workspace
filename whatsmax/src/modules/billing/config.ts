import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { env } from "@/lib/env"
import type { GatewayKey } from "./types"
import { resolveActiveCredentials } from "./credentials"

/**
 * Resolves per-gateway credentials from PaymentGatewayConfig (credentials are an
 * AES-encrypted JSON blob, keyed by test/live mode) with an env fallback —
 * the TS port of BillingGatewayRegistry::registerFromDatabase/registerFromConfig.
 * Secrets are read server-side only and never serialized to the client.
 */

export interface GatewayCredentials {
  /** Resolved credential map for the active (test/live) mode. */
  creds: Record<string, string>
  /** Whether the gateway runs in test/sandbox mode. */
  testMode: boolean
  /** Whether the row is enabled in the admin UI. */
  enabled: boolean
}

const APP_URL = (env.appUrl || "http://localhost:3000").replace(/\/$/, "")

export const SUCCESS_URL = `${APP_URL}/app/billing?checkout=success`
export const CANCEL_URL = `${APP_URL}/app/pricing?checkout=canceled`

export function webhookUrl(gateway: GatewayKey): string {
  return `${APP_URL}/api/webhooks/${gateway}`
}

/**
 * Load decrypted credentials for a gateway. Mirrors BillingGatewayRegistry:
 *
 *  1. registerFromDatabase — only `enabled` rows whose ACTIVE mode (test/live)
 *     holds a secret are registered (PaymentGatewayConfig::getActiveCredentials).
 *  2. registerFromConfig — otherwise the env fallback applies, when present.
 *
 * A row that exists but is disabled (or has no secret for the active mode) and
 * has no env fallback resolves to EMPTY credentials with `enabled: false`, so
 * every gateway's isConfigured() is false: it is hidden from the checkout
 * selector, rejected by POST /api/app/checkout and its webhook endpoint answers
 * 503 (src/app/api/webhooks/[gateway]/route.ts).
 */
export async function loadGatewayCredentials(
  gateway: GatewayKey
): Promise<GatewayCredentials | null> {
  let row
  try {
    row = await prisma.paymentGatewayConfig.findUnique({ where: { gateway } })
  } catch {
    row = null
  }
  if (!row) return envCredentials(gateway)

  if (row.enabled) {
    const raw = decryptJson<Record<string, unknown>>(row.credentials) ?? {}
    const creds = resolveActiveCredentials(gateway, raw, row.test_mode)
    if ((creds.secret_key ?? "") !== "") {
      return { creds, testMode: row.test_mode, enabled: true }
    }
  }

  return envCredentials(gateway) ?? { creds: {}, testMode: row.test_mode, enabled: false }
}

/**
 * Env-based fallback (config/billing.php). Only used in dev / when no DB row
 * exists. Returns null when nothing is configured.
 */
function envCredentials(gateway: GatewayKey): GatewayCredentials | null {
  const e = (k: string) => process.env[k] ?? ""
  const flag = (k: string) => process.env[k] === "true"

  switch (gateway) {
    case "stripe": {
      if (!flag("BILLING_STRIPE_ENABLED") || !e("STRIPE_SECRET")) return null
      return {
        creds: { secret_key: e("STRIPE_SECRET"), webhook_secret: e("STRIPE_WEBHOOK_SECRET") },
        testMode: true,
        enabled: true,
      }
    }
    case "paypal": {
      if (!flag("BILLING_PAYPAL_ENABLED") || !e("PAYPAL_CLIENT_ID")) return null
      return {
        creds: {
          client_id: e("PAYPAL_CLIENT_ID"),
          client_secret: e("PAYPAL_CLIENT_SECRET"),
          webhook_id: e("PAYPAL_WEBHOOK_ID"),
        },
        testMode: process.env.PAYPAL_SANDBOX !== "false",
        enabled: true,
      }
    }
    case "paddle": {
      if (!flag("BILLING_PADDLE_ENABLED") || !e("PADDLE_API_KEY")) return null
      return {
        creds: { api_key: e("PADDLE_API_KEY"), webhook_secret: e("PADDLE_WEBHOOK_SECRET") },
        testMode: e("PADDLE_ENVIRONMENT") !== "production",
        enabled: true,
      }
    }
    case "razorpay": {
      if (!flag("BILLING_RAZORPAY_ENABLED") || !e("RAZORPAY_KEY_ID")) return null
      return {
        creds: {
          publishable_key: e("RAZORPAY_KEY_ID"),
          secret_key: e("RAZORPAY_KEY_SECRET"),
          webhook_secret: e("RAZORPAY_WEBHOOK_SECRET"),
        },
        testMode: true,
        enabled: true,
      }
    }
    case "cashfree": {
      if (!flag("BILLING_CASHFREE_ENABLED") || !e("CASHFREE_CLIENT_ID")) return null
      return {
        creds: {
          publishable_key: e("CASHFREE_CLIENT_ID"),
          secret_key: e("CASHFREE_CLIENT_SECRET"),
        },
        testMode: process.env.CASHFREE_SANDBOX !== "false",
        enabled: true,
      }
    }
    case "tap": {
      if (!flag("BILLING_TAP_ENABLED") || !e("TAP_SECRET_KEY")) return null
      return { creds: { secret_key: e("TAP_SECRET_KEY") }, testMode: true, enabled: true }
    }
    case "paystack": {
      if (!flag("BILLING_PAYSTACK_ENABLED") || !e("PAYSTACK_SECRET_KEY")) return null
      return {
        creds: {
          secret_key: e("PAYSTACK_SECRET_KEY"),
          publishable_key: e("PAYSTACK_PUBLIC_KEY"),
        },
        testMode: true,
        enabled: true,
      }
    }
    case "xendit": {
      if (!flag("BILLING_XENDIT_ENABLED") || !e("XENDIT_SECRET_KEY")) return null
      return {
        creds: { secret_key: e("XENDIT_SECRET_KEY"), webhook_secret: e("XENDIT_WEBHOOK_TOKEN") },
        testMode: true,
        enabled: true,
      }
    }
    case "paymob": {
      if (!flag("BILLING_PAYMOB_ENABLED") || !e("PAYMOB_API_KEY")) return null
      return {
        creds: {
          secret_key: e("PAYMOB_API_KEY"),
          webhook_secret: e("PAYMOB_HMAC_SECRET"),
          publishable_key: e("PAYMOB_INTEGRATION_ID"),
          iframe_id: e("PAYMOB_IFRAME_ID"),
        },
        testMode: true,
        enabled: true,
      }
    }
    case "myfatoorah": {
      if (!flag("BILLING_MYFATOORAH_ENABLED") || !e("MYFATOORAH_API_KEY")) return null
      return {
        creds: { secret_key: e("MYFATOORAH_API_KEY") },
        testMode: process.env.MYFATOORAH_SANDBOX !== "false",
        enabled: true,
      }
    }
    case "mollie": {
      if (!flag("BILLING_MOLLIE_ENABLED") || !e("MOLLIE_API_KEY")) return null
      return {
        creds: { secret_key: e("MOLLIE_API_KEY") },
        testMode: e("MOLLIE_API_KEY").startsWith("test_"),
        enabled: true,
      }
    }
    case "square": {
      if (!flag("BILLING_SQUARE_ENABLED") || !e("SQUARE_ACCESS_TOKEN") || !e("SQUARE_LOCATION_ID"))
        return null
      return {
        creds: {
          secret_key: e("SQUARE_ACCESS_TOKEN"),
          publishable_key: e("SQUARE_LOCATION_ID"),
          webhook_secret: e("SQUARE_SIGNATURE_KEY"),
        },
        testMode: process.env.SQUARE_SANDBOX !== "false",
        enabled: true,
      }
    }
    case "mercadopago": {
      if (!flag("BILLING_MERCADOPAGO_ENABLED") || !e("MERCADOPAGO_ACCESS_TOKEN")) return null
      return {
        creds: {
          secret_key: e("MERCADOPAGO_ACCESS_TOKEN"),
          webhook_secret: e("MERCADOPAGO_WEBHOOK_SECRET"),
        },
        testMode: true,
        enabled: true,
      }
    }
    case "iyzico": {
      if (!flag("BILLING_IYZICO_ENABLED") || !e("IYZICO_API_KEY")) return null
      return {
        creds: {
          api_key: e("IYZICO_API_KEY"),
          secret_key: e("IYZICO_SECRET_KEY"),
          merchant_id: e("IYZICO_MERCHANT_ID"),
        },
        testMode: process.env.IYZICO_SANDBOX !== "false",
        enabled: true,
      }
    }
    default:
      return null
  }
}
