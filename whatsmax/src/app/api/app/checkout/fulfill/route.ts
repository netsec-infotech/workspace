import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { getGateway } from "@/modules/billing/registry"

/**
 * POST /api/app/checkout/fulfill — fulfil a checkout from the success-URL return
 * params (Stripe ?session_id, MyFatoorah ?paymentId) when the webhook can't reach
 * the host (e.g. localhost). Ports Client\BillingController::tryFulfil. Safe to
 * call concurrently with the webhook — the (gateway, gateway_transaction_id) and
 * (gateway, gateway_subscription_id) unique constraints prevent duplicates.
 *
 * The session id is passed with the signed-in user, so a checkout can only be
 * fulfilled by the account that paid for it, and only once (see
 * claimCheckoutFulfilment).
 */

const bodySchema = z.object({
  session_id: z.string().optional(),
  payment_id: z.string().optional(),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  const body = await parseBody(req, bodySchema)

  const results: Record<string, { ok: boolean; error?: string | null }> = {}

  if (body.session_id) {
    const stripe = await getGateway("stripe")
    if (stripe) {
      try {
        const r = await stripe.fulfillCheckoutSession(body.session_id, Number(user.id))
        results.stripe = { ok: r.ok, error: r.error }
      } catch (e) {
        results.stripe = { ok: false, error: (e as Error).message }
      }
    }
  }

  if (body.payment_id) {
    const mf = await getGateway("myfatoorah")
    if (mf) {
      try {
        const r = await mf.fulfillCheckoutSession(body.payment_id, Number(user.id))
        results.myfatoorah = { ok: r.ok, error: r.error }
      } catch (e) {
        results.myfatoorah = { ok: false, error: (e as Error).message }
      }
    }
  }

  return ok({ results })
})
