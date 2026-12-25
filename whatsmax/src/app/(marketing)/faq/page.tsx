import type { Metadata } from "next"
import { MarketingHero } from "@/components/marketing/marketing-hero"
import { FaqSection } from "@/components/marketing/landing/faq-section"
import { getPublicLanding, redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { collect, lv } from "@/modules/marketing/landing-settings"

/** FAQ page — Pages/marketing/Faq.jsx, driven by `landing.faq_*`. */
export async function generateMetadata(): Promise<Metadata> {
  const landing = await getPublicLanding()
  return {
    title: lv(landing, "faq_title") || "FAQ",
    description: lv(landing, "faq_subtitle"),
  }
}

export default async function FaqPage() {
  await redirectIfLandingDisabled()
  const landing = await getPublicLanding()
  const faqs = collect(landing, "faq", 5, ["q", "a"] as const).filter((f) => f.a.trim() !== "")

  return (
    <div>
      <MarketingHero
        eyebrow={lv(landing, "faq_badge") || "FAQ"}
        title={lv(landing, "faq_title")}
        subtitle={lv(landing, "faq_subtitle")}
      />
      <FaqSection title="" faqs={faqs} contactCard />
    </div>
  )
}
