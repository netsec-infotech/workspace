import Link from "next/link"
import type { Metadata } from "next"
import { Button } from "@/components/ui/button"
import { BrandLogo } from "@/components/ui/brand-logo"
import { MarketingHero } from "@/components/marketing/marketing-hero"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { getPublicLanding, redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { lines, lv } from "@/modules/marketing/landing-settings"

/** Integrations page — Pages/marketing/Integrations.jsx, driven by `landing.intcat_*`. */
export async function generateMetadata(): Promise<Metadata> {
  const [landing, { t }] = await Promise.all([getPublicLanding(), getT()])
  return {
    title: lv(landing, "integrations_page_title") || t("nav.integrations"),
    description: lv(landing, "integrations_page_subtitle"),
  }
}

export default async function IntegrationsPage() {
  await redirectIfLandingDisabled()
  const [landing, branding, { t }] = await Promise.all([getPublicLanding(), getBranding(), getT()])
  const s = (name: string) => lv(landing, name)

  const categories = Array.from({ length: 7 }, (_, i) => ({
    title: s(`intcat_${i + 1}_title`),
    items: lines(s(`intcat_${i + 1}_items`)),
  })).filter((c) => c.title && c.items.length > 0)

  return (
    <div>
      <MarketingHero
        eyebrow={s("integrations_page_badge")}
        title={s("integrations_page_title")}
        subtitle={s("integrations_page_subtitle")}
      />

      <section className="mx-auto max-w-6xl space-y-12 px-4 py-20">
        {categories.map((cat) => (
          <div key={cat.title}>
            <h2 className="font-display text-lg font-bold tracking-tight">{cat.title}</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {cat.items.map((name) => (
                <li
                  key={name}
                  className="bg-card hover:border-primary/40 flex items-center gap-3 rounded-2xl border p-4 transition-colors hover:shadow-sm"
                >
                  <BrandLogo brand={name} size="lg" />
                  <span className="text-sm font-medium">{name}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {categories.length === 0 && (
          <p className="text-muted-foreground text-center">{t("integrations_page.none_listed")}</p>
        )}
      </section>

      <section className="bg-muted/30 border-t py-20">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {t("integrations_page.cta_title")}
          </h2>
          <p className="text-muted-foreground mt-3">
            {t("integrations_page.cta_subtitle", { name: branding.appName })}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button asChild size="lg" className="rounded-full">
              <Link href="/register">{t("pricing.get_started_free")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full">
              <Link href="/contact">{t("integrations_page.contact_sales")}</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
