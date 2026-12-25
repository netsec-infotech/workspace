import { redirect } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { buildCheckoutSummary } from "@/modules/billing/service"
import { listGatewaysForFrontend } from "@/modules/billing/registry"
import { CheckoutClient } from "@/components/billing/checkout-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("pricing.checkout_title") }
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string
    cycle?: string
    session_id?: string
  }>
}) {
  await requireUserPage()
  const sp = await searchParams

  const slug = sp.plan ?? ""
  const cycle = sp.cycle === "year" ? "year" : "month"

  if (!slug) redirect("/app/pricing")

  const [summary, gateways] = await Promise.all([
    buildCheckoutSummary(slug, cycle),
    listGatewaysForFrontend(),
  ])

  if (!summary) redirect("/app/pricing")

  return (
    <CheckoutClient summary={summary} gateways={gateways} sessionId={sp.session_id} />
  )
}
