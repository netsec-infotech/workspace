import type { BillingGateway, GatewayDescriptor, GatewayKey } from "./types"
import { StripeGateway } from "./gateways/stripe"
import { PayPalGateway } from "./gateways/paypal"
import { PaddleGateway } from "./gateways/paddle"
import { RazorpayGateway } from "./gateways/razorpay"
import { CashfreeGateway } from "./gateways/cashfree"
import { TapGateway } from "./gateways/tap"
import { PaystackGateway } from "./gateways/paystack"
import { XenditGateway } from "./gateways/xendit"
import { PaymobGateway } from "./gateways/paymob"
import { MyFatoorahGateway } from "./gateways/myfatoorah"
import { MollieGateway } from "./gateways/mollie"
import { SquareGateway } from "./gateways/square"
import { MercadoPagoGateway } from "./gateways/mercadopago"
import { IyzicoGateway } from "./gateways/iyzico"

/**
 * Gateway registry — the TS port of BillingGatewayRegistry. Each gateway loads
 * its (decrypted) credentials lazily from PaymentGatewayConfig via `.create()`.
 */

const FACTORIES: Record<GatewayKey, () => Promise<BillingGateway>> = {
  stripe: () => StripeGateway.create(),
  paypal: () => PayPalGateway.create(),
  paddle: () => PaddleGateway.create(),
  razorpay: () => RazorpayGateway.create(),
  cashfree: () => CashfreeGateway.create(),
  tap: () => TapGateway.create(),
  paystack: () => PaystackGateway.create(),
  xendit: () => XenditGateway.create(),
  paymob: () => PaymobGateway.create(),
  myfatoorah: () => MyFatoorahGateway.create(),
  mollie: () => MollieGateway.create(),
  square: () => SquareGateway.create(),
  mercadopago: () => MercadoPagoGateway.create(),
  iyzico: () => IyzicoGateway.create(),
}

const LABELS: Record<GatewayKey, string> = {
  stripe: "Stripe",
  paypal: "PayPal",
  paddle: "Paddle",
  razorpay: "Razorpay",
  cashfree: "Cashfree",
  tap: "Tap",
  paystack: "Paystack",
  xendit: "Xendit",
  paymob: "Paymob",
  myfatoorah: "MyFatoorah",
  mollie: "Mollie",
  square: "Square",
  mercadopago: "Mercado Pago",
  iyzico: "iyzico",
}

export const GATEWAY_KEYS = Object.keys(FACTORIES) as GatewayKey[]

export function isGatewayKey(value: string): value is GatewayKey {
  // Own-property check only: `in` also matches inherited Object.prototype keys,
  // so "constructor" / "toString" would resolve as gateways and hand the
  // webhook route a bogus object.
  return Object.hasOwn(FACTORIES, value)
}

/** Resolve a gateway instance (with credentials loaded) by key, or null. */
export async function getGateway(name: string): Promise<BillingGateway | null> {
  if (!isGatewayKey(name)) return null
  return FACTORIES[name]()
}

/**
 * Frontend-safe gateway list with configured flags (no secrets) — used by the
 * pricing/checkout pages. Mirrors BillingGatewayRegistry::listForFrontend.
 */
export async function listGatewaysForFrontend(): Promise<GatewayDescriptor[]> {
  const entries = await Promise.all(
    GATEWAY_KEYS.map(async (key) => {
      const g = await FACTORIES[key]()
      return { key, name: g.name() || LABELS[key], configured: g.isConfigured() }
    })
  )
  return entries
}

/** Only gateways that have credentials configured. */
export async function configuredGateways(): Promise<GatewayDescriptor[]> {
  return (await listGatewaysForFrontend()).filter((g) => g.configured)
}
