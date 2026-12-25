import Link from "next/link"
import type { Metadata } from "next"
import { Button } from "@/components/ui/button"
import { MarketingHero } from "@/components/marketing/marketing-hero"
import { PricingPlans } from "@/components/marketing/pricing-plans"
import { Testimonials } from "@/components/marketing/landing/testimonials"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { getPublicLanding, redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { collect, isOn, lv } from "@/modules/marketing/landing-settings"
import { getPublicPlans } from "@/modules/marketing/public-plans"

/** Pricing page — Pages/marketing/Pricing.jsx: plans, then the landing testimonials. */
export async function generateMetadata(): Promise<Metadata> {
  const [branding, { t }] = await Promise.all([getBranding(), getT()])
  return {
    title: t("pricing.title"),
    description: t("pricing.meta_desc", { name: branding.appName }),
  }
}

export default async function PricingPage() {
  await redirectIfLandingDisabled()
  const [plans, landing, { t }] = await Promise.all([getPublicPlans(), getPublicLanding(), getT()])
  const testimonials = collect(
    landing,
    "testimonial",
    6,
    ["name", "role", "text", "avatar"] as const
  ).filter((item) => item.text.trim() !== "")

  return (
    <div>
      <MarketingHero
        eyebrow={t("pricing.title")}
        title={t("pricing.simple_transparent")}
        subtitle={t("pricing.choose_plan_no_fees")}
      />

      <section className="bg-muted/30 py-16">
        <div className="mx-auto max-w-6xl px-4">
          {plans.length > 0 ? (
            <PricingPlans plans={plans} />
          ) : (
            <p className="text-muted-foreground py-16 text-center">{t("pricing.no_plans_yet")}</p>
          )}
        </div>
      </section>

      {isOn(landing, "landing.testimonials_enabled") && (
        <Testimonials
          badge={t("landing.testimonials_badge")}
          title={lv(landing, "testimonials_title") || t("landing.testimonials_title")}
          items={testimonials.slice(0, 3)}
          tone="page"
        />
      )}

      <section className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {t("pricing.ready_to_start")}
        </h2>
        <p className="text-muted-foreground mt-3">{t("pricing.ready_to_start_sub")}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg" className="rounded-full">
            <Link href="/register">{t("pricing.start_free_trial")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full">
            <Link href="/contact">{t("pricing.talk_to_sales")}</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
