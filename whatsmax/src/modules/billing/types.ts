import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"

/** Billing cycle vocabulary, mirroring the Laravel app. */
export type BillingCycle = "month" | "year"

/** Canonical gateway keys (10 supported providers). */
export type GatewayKey =
  | "stripe"
  | "paypal"
  | "paddle"
  | "razorpay"
  | "cashfree"
  | "tap"
  | "paystack"
  | "xendit"
  | "paymob"
  | "myfatoorah"
  | "mollie"
  | "square"
  | "mercadopago"
  | "iyzico"

/** Result of starting a checkout — either a hosted redirect URL or an error. */
export interface CheckoutResult {
  /** Hosted-checkout / approval URL to redirect the user to. */
  url?: string
  /** Human-readable error message (shown to the user). */
  error?: string
  /** Some gateways (e.g. Cashfree) need a session id handed to their JS SDK. */
  checkout?: Record<string, unknown>
  /** Gateway subscription id when known immediately (PayPal etc.). */
  subscriptionId?: string
}

/** Result of a mutate-style operation (cancel/changePlan/refund/fulfil). */
export interface OpResult {
  ok: boolean
  error?: string | null
  subscription?: Subscription | null
}

/**
 * Gateway abstraction — the TS port of the Laravel BillingGatewayInterface.
 * Every provider implements this exact contract so the registry, checkout API
 * and webhook routes are gateway-agnostic.
 */
export interface BillingGateway {
  /** Canonical key (e.g. "stripe"). */
  readonly key: GatewayKey
  /** Human-readable name (e.g. "Stripe"). */
  name(): string
  /** Whether credentials are present for this gateway. */
  isConfigured(): boolean

  /** Start a checkout for the given plan + billing cycle. */
  createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult>

  /** Handle an inbound webhook (verify, dedupe, update subscription/transaction). */
  handleWebhook(req: Request): Promise<Response>

  /** Cancel the subscription at the gateway. */
  cancel(sub: Subscription): Promise<boolean>

  /** Sync subscription status from the gateway into the local model. */
  sync(sub: Subscription): Promise<boolean>

  /** Change plan (upgrade/downgrade). */
  changePlan(sub: Subscription, newPlan: Plan, cycle: BillingCycle): Promise<OpResult>

  /**
   * Fulfil a checkout when the user lands on the success URL.
   *
   * `expectedUserId` is the signed-in user making the request; gateways that
   * carry the buyer in their session metadata refuse to fulfil someone else's
   * checkout. Omitted on server-side paths (webhooks), which are already
   * authenticated by signature.
   */
  fulfillCheckoutSession(sessionId: string, expectedUserId?: number | null): Promise<OpResult>

  /**
   * Refund a captured payment at the gateway (full when amountCents is null,
   * otherwise a partial refund of that many cents). Marks the transaction refunded
   * on success. Mirrors the Laravel BillingGatewayInterface::refund.
   */
  refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult>
}

/** Frontend-facing gateway descriptor (no secrets). */
export interface GatewayDescriptor {
  key: GatewayKey
  name: string
  configured: boolean
}
