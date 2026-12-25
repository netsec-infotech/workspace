import type { Metadata } from "next"
import { env } from "@/lib/env"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { getPublicLanding, redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { collect, collectPlain, isOn, lines, lv } from "@/modules/marketing/landing-settings"
import { getPublicPlans } from "@/modules/marketing/public-plans"
import { LandingHero } from "@/components/marketing/landing-hero"
import { ModuleStack } from "@/components/marketing/module-stack"
import { LandingCta } from "@/components/marketing/landing-cta"
import { MetricsBand } from "@/components/marketing/landing/metrics-band"
import { TrustedBy } from "@/components/marketing/landing/trusted-by"
import { ChannelsShowcase } from "@/components/marketing/landing/channels-showcase"
import { ProblemSolution } from "@/components/marketing/landing/problem-solution"
import { IconGrid } from "@/components/marketing/landing/icon-grid"
import { HowItWorks } from "@/components/marketing/landing/how-it-works"
import { IntegrationsStrip } from "@/components/marketing/landing/integrations-strip"
import { HomePricing } from "@/components/marketing/landing/home-pricing"
import { Testimonials } from "@/components/marketing/landing/testimonials"
import { FaqSection } from "@/components/marketing/landing/faq-section"
import { JsonLd, buildLandingJsonLd } from "@/components/marketing/landing/json-ld"

/**
 * Home page — the port of Pages/Welcome.jsx: fourteen sections, each with its
 * admin toggle and copy from Site content (`landing.*`), in Laravel's order.
 */

const TRIPLE = ["icon", "title", "desc"] as const

/** SeoHead in Welcome.jsx: the SEO tab wins, the hero copy backs it up. */
export async function generateMetadata(): Promise<Metadata> {
  const [landing, branding] = await Promise.all([getPublicLanding(), getBranding()])
  const title = lv(landing, "seo_title") || lv(landing, "hero_title") || branding.appName
  const description = lv(landing, "seo_description") || lv(landing, "hero_subtitle") || ""
  const keywords = lv(landing, "seo_keywords")
  const ogImage = lv(landing, "seo_og_image")
  return {
    title: { absolute: title },
    description,
    keywords: keywords ? keywords.split(",").map((k) => k.trim()).filter(Boolean) : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      siteName: branding.appName,
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: ogImage
      ? { card: "summary_large_image", title, description, images: [ogImage] }
      : { card: "summary_large_image", title, description },
  }
}

export default async function HomePage() {
  await redirectIfLandingDisabled()
  const [landing, branding, plans, { t }] = await Promise.all([
    getPublicLanding(),
    getBranding(),
    getPublicPlans(),
    getT(),
  ])
  const s = (name: string) => lv(landing, name)

  const faqs = collect(landing, "faq", 5, ["q", "a"] as const).filter((f) => f.a.trim() !== "")
  const description = s("seo_description") || s("hero_subtitle")
  const jsonLd = buildLandingJsonLd({
    appName: branding.appName,
    origin: env.appUrl.replace(/\/$/, ""),
    description,
    faqs,
    logo: branding.logoUrl,
  })

  // Integrations strip chips come from the Integrations page categories.
  const stripNames = Array.from({ length: 6 }, (_, i) => lines(s(`intcat_${i + 1}_items`)))
    .flat()
    .slice(0, 12)

  return (
    <>
      <JsonLd data={jsonLd} />

      {isOn(landing, "landing.hero_enabled") && (
        <LandingHero
          badge={s("hero_badge")}
          title={s("hero_title")}
          subtitle={s("hero_subtitle")}
          ctaPrimary={s("hero_cta_primary")}
          ctaSecondary={s("hero_cta_secondary")}
          trust={collectPlain(landing, "hero_trust", 3)}
        />
      )}

      {isOn(landing, "landing.metrics_enabled") && (
        <MetricsBand
          metrics={collect(landing, "metric", 4, ["value", "label"] as const, "value")}
        />
      )}

      {isOn(landing, "landing.stats_enabled") && (
        <TrustedBy
          heading={s("stats_heading")}
          brands={collect(landing, "stats", 6, ["label"] as const).map((b) => b.label)}
        />
      )}

      {isOn(landing, "landing.channels_enabled") && (
        <ChannelsShowcase
          badge={s("channels_badge")}
          title={s("channels_title")}
          subtitle={s("channels_subtitle")}
          channels={collect(landing, "channel", 7, ["key", "title", "desc"] as const, "title")}
        />
      )}

      {isOn(landing, "landing.problems_enabled") && (
        <ProblemSolution
          problemsTitle={s("problems_title")}
          problems={collectPlain(landing, "problem", 4)}
          solutionTitle={s("solution_title")}
          solutionDesc={s("solution_desc")}
          solutions={collectPlain(landing, "solution", 4)}
        />
      )}

      {isOn(landing, "landing.features_enabled") && (
        <>
          <IconGrid
            id="features"
            badge={s("features_badge")}
            title={s("features_title")}
            subtitle={s("features_subtitle")}
            items={collect(landing, "feature", 9, TRIPLE, "title")}
          />
          <ModuleStack />
        </>
      )}

      {isOn(landing, "landing.howitworks_enabled") && (
        <HowItWorks
          badge={s("howitworks_badge")}
          title={s("howitworks_title")}
          subtitle={s("howitworks_subtitle")}
          steps={collect(landing, "step", 3, ["title", "desc"] as const)}
          ctaLabel={s("hero_cta_primary") || t("welcome.get_started_free")}
        />
      )}

      {isOn(landing, "landing.integrations_strip_enabled") && (
        <IntegrationsStrip
          title={s("integrations_strip_title")}
          subtitle={s("integrations_strip_subtitle")}
          names={stripNames}
        />
      )}

      {isOn(landing, "landing.why_enabled") && (
        <IconGrid
          badge={s("why_badge")}
          title={s("why_title")}
          subtitle={s("why_subtitle")}
          items={collect(landing, "why", 6, TRIPLE, "title")}
        />
      )}

      {isOn(landing, "landing.security_enabled") && (
        <IconGrid
          badge={s("security_badge")}
          title={s("security_title")}
          subtitle={s("security_subtitle")}
          items={collect(landing, "security", 4, TRIPLE, "title")}
          columns={4}
          centered
          tone="muted"
        />
      )}

      <HomePricing plans={plans} />

      {isOn(landing, "landing.testimonials_enabled") && (
        <Testimonials
          badge={s("testimonials_badge")}
          title={s("testimonials_title")}
          subtitle={s("testimonials_subtitle")}
          items={collect(landing, "testimonial", 6, ["name", "role", "text", "avatar"] as const).filter(
            (item) => item.text.trim() !== ""
          )}
          tone="page"
        />
      )}

      {isOn(landing, "landing.faq_enabled") && (
        <FaqSection
          badge={s("faq_badge")}
          title={s("faq_title")}
          subtitle={s("faq_subtitle")}
          faqs={faqs}
        />
      )}

      {isOn(landing, "landing.cta_enabled") && (
        <LandingCta
          title={s("cta_title")}
          subtitle={s("cta_subtitle")}
          ctaPrimary={s("cta_primary")}
          ctaSecondary={s("cta_secondary")}
        />
      )}
    </>
  )
}
