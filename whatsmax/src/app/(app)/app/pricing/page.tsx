import { cookies } from "next/headers"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { listPricingPlans, resolveDisplayCurrency } from "@/modules/billing/service"
import { listGatewaysForFrontend } from "@/modules/billing/registry"
import { PricingClient } from "@/components/billing/pricing-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("pricing.title") }
}

/**
 * Ports PricingController::index — plan prices are converted to the viewer's
 * display currency (user → workspace → `display_currency` cookie → default) and
 * the `?checkout=canceled` / `?error=` / `?checkout=success` banners are shown.
 */
export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; error?: string; success?: string }>
}) {
  const user = await requireUserPage()
  const [sp, cookieStore, { t }] = await Promise.all([searchParams, cookies(), getT()])

  const display = await resolveDisplayCurrency(user, cookieStore.get("display_currency")?.value)
  const [plans, gateways] = await Promise.all([
    listPricingPlans(display),
    listGatewaysForFrontend(),
  ])
  return (
    <PricingClient
      plans={plans}
      gateways={gateways}
      displayCurrency={display.code}
      flash={{
        error: sp.error ?? (sp.checkout === "canceled" ? t("pricing.checkout_canceled") : null),
        success:
          sp.success ??
          (sp.checkout === "success" ? t("pricing.payment_success") : null),
      }}
    />
  )
}
