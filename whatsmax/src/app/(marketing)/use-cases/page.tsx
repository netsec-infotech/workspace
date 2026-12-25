import Link from "next/link"
import type { Metadata } from "next"
import {
  LifeBuoy,
  Megaphone,
  Briefcase,
  ShoppingBag,
  GraduationCap,
  Building2,
  type LucideIcon,
} from "lucide-react"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { redirectIfLandingDisabled } from "@/modules/marketing/landing-service"
import { Button } from "@/components/ui/button"
import { MarketingHero } from "@/components/marketing/marketing-hero"

export async function generateMetadata(): Promise<Metadata> {
  const [branding, { t }] = await Promise.all([getBranding(), getT()])
  return {
    title: t("nav.use_cases"),
    description: t("use_cases.meta_desc_teams", { name: branding.appName }),
  }
}

/**
 * The six audiences the page speaks to. The copy lives under `use_cases.case_*`
 * so every industry block translates with the rest of the marketing site.
 */
const USE_CASES: { icon: LucideIcon; slug: string }[] = [
  { icon: LifeBuoy, slug: "support" },
  { icon: Megaphone, slug: "marketing" },
  { icon: Briefcase, slug: "sales" },
  { icon: ShoppingBag, slug: "ecommerce" },
  { icon: GraduationCap, slug: "education" },
  { icon: Building2, slug: "agencies" },
]

/** Each case lists exactly four bullets (`…_b1` … `…_b4`). */
const BULLETS = [1, 2, 3, 4] as const

export default async function UseCasesPage() {
  // Pages/marketing/UseCases.jsx carries no `landing.*` copy; only the master
  // switch and the brand name apply here.
  await redirectIfLandingDisabled()
  const [{ appName }, { t }] = await Promise.all([getBranding(), getT()])
  return (
    <div>
      <MarketingHero
        eyebrow={t("nav.use_cases")}
        title={t("use_cases.hero_title_teams")}
        subtitle={t("use_cases.hero_subtitle_teams", { name: appName })}
      />

      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="grid gap-6 lg:grid-cols-2">
          {USE_CASES.map((uc) => (
            <div
              key={uc.slug}
              className="bg-card hover:border-primary/40 rounded-2xl border p-7 shadow-sm transition-colors"
            >
              <div className="bg-brand-gradient-soft text-brand flex h-11 w-11 items-center justify-center rounded-xl">
                <uc.icon className="h-6 w-6" />
              </div>
              <p className="text-muted-foreground mt-4 text-xs font-semibold tracking-wide uppercase">
                {t(`use_cases.case_${uc.slug}_label`)}
              </p>
              <h3 className="mt-1 text-lg font-bold">{t(`use_cases.case_${uc.slug}_title`)}</h3>
              <p className="text-muted-foreground mt-2 text-sm">
                {t(`use_cases.case_${uc.slug}_desc`)}
              </p>
              <ul className="mt-5 space-y-2">
                {BULLETS.map((n) => (
                  <li key={n} className="text-muted-foreground flex items-start gap-2 text-sm">
                    <span className="bg-primary mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full" />
                    {t(`use_cases.case_${uc.slug}_b${n}`)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-muted/30 border-t py-20">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("use_cases.find_your_use_case")}
          </h2>
          <p className="text-muted-foreground mt-3">
            {t("use_cases.find_your_use_case_sub", { name: appName })}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button asChild size="lg">
              <Link href="/register">{t("pricing.get_started_free")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pricing">{t("use_cases.view_pricing")}</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
