import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { effectiveSubscription, paginateUserTransactions } from "@/modules/billing/service"
import { getGateway } from "@/modules/billing/registry"
import { BillingClient } from "@/components/billing/billing-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("subscription.billing") }
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    checkout?: string
    session_id?: string
    paymentId?: string
    order_id?: string
    page?: string
  }>
}) {
  const user = await requireUserPage()
  const sp = await searchParams

  // When returning from a gateway success URL, attempt fulfilment before reading
  // the transaction list. Guarded by unique constraints against the webhook.
  // Mirrors Client\BillingController::tryFulfil.
  if (sp.session_id) {
    const stripe = await getGateway("stripe")
    if (stripe) await stripe.fulfillCheckoutSession(sp.session_id, Number(user.id)).catch(() => undefined)
  }
  if (sp.paymentId) {
    const mf = await getGateway("myfatoorah")
    if (mf) await mf.fulfillCheckoutSession(sp.paymentId, Number(user.id)).catch(() => undefined)
  }

  // Client\BillingController::index → paginate(20)
  const [transactions, effective] = await Promise.all([
    paginateUserTransactions(user.id, Number(sp.page ?? 1) || 1),
    effectiveSubscription(user),
  ])

  const currentPlan = effective
    ? {
        name: effective.plan.name,
        status: effective.subscription.status ?? "active",
        renews_at:
          effective.kind === "user"
            ? effective.subscription.renews_at?.toISOString() ?? null
            : effective.subscription.ends_at?.toISOString() ?? null,
      }
    : null

  return (
    <BillingClient
      transactions={transactions}
      currentPlan={currentPlan}
      checkoutSuccess={sp.checkout === "success"}
    />
  )
}
