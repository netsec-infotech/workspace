import Link from "next/link"
import type { Metadata } from "next"
import { Globe } from "lucide-react"
import { Button } from "@/components/ui/button"
import { MarketingHero } from "@/components/marketing/marketing-hero"
import { LandingIcon } from "@/components/marketing/landing/icons"
import { getT } from "@/lib/t"
import { getPublicLanding, redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { collect, lv } from "@/modules/marketing/landing-settings"

/** About page — the port of Pages/marketing/About.jsx, driven by `landing.about_*`. */
export async function generateMetadata(): Promise<Metadata> {
  const [landing, { t }] = await Promise.all([getPublicLanding(), getT()])
  return {
    title: lv(landing, "about_title") || t("nav.about"),
    description: lv(landing, "about_subtitle"),
  }
}

export default async function AboutPage() {
  await redirectIfLandingDisabled()
  const [landing, { t }] = await Promise.all([getPublicLanding(), getT()])
  const s = (name: string) => lv(landing, name)

  const storyParagraphs = s("about_story_body")
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean)
  const values = collect(landing, "about_value", 4, ["icon", "title", "desc"] as const, "title")
  const stats = collect(landing, "about_stat", 4, ["value", "label"] as const, "value")

  return (
    <div>
      <MarketingHero eyebrow={s("about_badge")} title={s("about_title")} subtitle={s("about_subtitle")} />

      {stats.length > 0 && (
        <section className="border-b">
          <dl className="mx-auto grid max-w-5xl grid-cols-2 gap-px px-4 py-12 sm:grid-cols-4">
            {stats.map((stat, i) => (
              <div key={`${stat.label}-${i}`} className="px-4 text-center">
                <dd className="text-brand font-display text-3xl font-bold tracking-tight">
                  {stat.value}
                </dd>
                <dt className="text-muted-foreground mt-1 text-sm">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </section>
      )}

      {storyParagraphs.length > 0 && (
        <section className="mx-auto max-w-3xl px-4 py-20">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {s("about_story_title")}
          </h2>
          <div className="text-muted-foreground mt-6 space-y-4 text-base leading-relaxed">
            {storyParagraphs.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </section>
      )}

      {values.length > 0 && (
        <section className="bg-muted/30 border-y py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="font-display text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {t("about_page.values_title")}
            </h2>
            <ul className="mt-12 grid gap-6 sm:grid-cols-2">
              {values.map((v, i) => (
                <li key={`${v.title}-${i}`} className="bg-card border-border rounded-3xl border p-7">
                  <span className="bg-brand-gradient-soft text-brand flex h-12 w-12 items-center justify-center rounded-2xl">
                    <LandingIcon slug={v.icon} className="h-6 w-6" />
                  </span>
                  <h3 className="font-display mt-4 text-lg font-bold tracking-tight">{v.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{v.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="text-brand mx-auto flex h-12 w-12 items-center justify-center">
          <Globe className="h-10 w-10" aria-hidden />
        </div>
        <h2 className="font-display mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
          {s("about_cta_title")}
        </h2>
        {s("about_cta_subtitle") && (
          <p className="text-muted-foreground mt-3">{s("about_cta_subtitle")}</p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg" className="rounded-full">
            <Link href="/register">{t("pricing.get_started_free")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full">
            <Link href="/contact">{t("nav.contact")}</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
