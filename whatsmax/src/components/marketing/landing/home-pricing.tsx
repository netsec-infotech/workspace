import { PricingPlans, type PricingPlan } from "@/components/marketing/pricing-plans"
import { getT } from "@/lib/t"
import { SectionHeading } from "./section-heading"

/** Home-page pricing — Welcome.jsx PricingSection. Hidden when no plan is enabled. */
export async function HomePricing({ plans }: { plans: PricingPlan[] }) {
  if (plans.length === 0) return null
  const { t } = await getT()
  return (
    <section id="pricing" className="bg-muted border-border scroll-mt-20 border-y">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionHeading
          badge={t("pricing.title")}
          title={t("pricing.simple_transparent")}
          subtitle={t("pricing.choose_plan_anytime")}
        />
        <div className="mt-14">
          <PricingPlans plans={plans} />
        </div>
      </div>
    </section>
  )
}
