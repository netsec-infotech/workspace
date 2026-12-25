import { redirect } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { CheckoutSdkClient } from "@/components/billing/checkout-sdk-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("pricing.redirecting") }
}

/**
 * Interstitial for gateways that have no hosted redirect URL and must launch
 * their JS SDK from a session id (Cashfree). Ports CheckoutController::store's
 * `Inertia::render('client/Checkout/Sdk', …)` branch. The session id is not a
 * secret (it is the value the provider's own script consumes in the browser).
 */
export default async function CheckoutSdkPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; session_id?: string; mode?: string; plan?: string }>
}) {
  await requireUserPage()
  const sp = await searchParams
  if (!sp.provider || !sp.session_id) redirect("/app/pricing")

  return (
    <CheckoutSdkClient
      checkout={{
        provider: sp.provider,
        session_id: sp.session_id,
        mode: sp.mode === "production" ? "production" : "sandbox",
      }}
      planName={sp.plan ?? ""}
    />
  )
}
