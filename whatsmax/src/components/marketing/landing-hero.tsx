import Link from "next/link"
import Image from "next/image"
import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getT } from "@/lib/t"

/**
 * Landing hero — Welcome.jsx HeroSection: centered value proposition over a
 * soft brand glow, the trust lines under the buttons, and the product view
 * framed directly beneath so it breaks the fold and pulls the reader in.
 *
 * The shot is the shared inbox screenshot from the buyer docs
 * (documentations/cloud-docs/.vuepress/public/images/screenshots/app-inbox.png,
 * 2880×1800), copied into public/marketing.
 */
const HERO_IMAGE = "/marketing/app-inbox.png"

export async function LandingHero({
  badge,
  title,
  subtitle,
  ctaPrimary,
  ctaSecondary,
  trust = [],
}: {
  badge?: string
  title: string
  subtitle: string
  ctaPrimary: string
  ctaSecondary: string
  /** `hero_trust_1..3` — "No credit card required" and friends. */
  trust?: string[]
}) {
  const { t } = await getT()
  return (
    <section className="marketing-glow relative isolate overflow-hidden pt-34 pb-20 sm:pt-38 lg:pt-44 lg:pb-28">
      <div className="relative mx-auto flex max-w-7xl flex-col items-center px-4 sm:px-6 lg:px-8">
        {badge && (
          <div
            data-reveal
            className="border-border bg-card flex items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 shadow-sm"
          >
            <span className="bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[10px] font-bold tracking-widest uppercase">
              {t("landing.badge_new")}
            </span>
            <span className="text-foreground/80 text-sm font-medium">{badge}</span>
          </div>
        )}

        <h1
          data-reveal
          style={{ animationDelay: "80ms" }}
          className="font-display mt-7 max-w-4xl text-center text-4xl leading-[1.1] font-bold tracking-tight text-balance md:text-5xl lg:text-6xl"
        >
          {title}
        </h1>

        <p
          data-reveal
          style={{ animationDelay: "160ms" }}
          className="text-muted-foreground mt-6 max-w-2xl text-center text-base leading-relaxed text-pretty md:text-lg"
        >
          {subtitle}
        </p>

        <div
          data-reveal
          style={{ animationDelay: "240ms" }}
          className="mt-9 flex flex-col items-center gap-3 sm:flex-row"
        >
          {ctaPrimary && (
            <Button asChild size="lg" className="rounded-full px-7 text-base">
              <Link href="/register">
                {ctaPrimary}
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          )}
          {ctaSecondary && (
            <Button
              asChild
              size="lg"
              variant="outline"
              className="bg-card rounded-full px-7 text-base"
            >
              <Link href="/pricing">{ctaSecondary}</Link>
            </Button>
          )}
        </div>

        {trust.length > 0 && (
          <ul
            data-reveal
            style={{ animationDelay: "280ms" }}
            className="text-muted-foreground mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm"
          >
            {trust.map((line, i) => (
              <li key={`${line}-${i}`} className="flex items-center gap-1.5">
                <Check className="text-brand h-4 w-4" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        )}

        <div
          data-reveal
          style={{ animationDelay: "320ms" }}
          className="bg-brand-gradient mt-14 w-full max-w-6xl rounded-3xl p-2 shadow-ink/15 shadow-2xl"
        >
          {/* The frame is the brand gradient itself; the shot sits inside it on
              a radius one step tighter so the two curves stay concentric. */}
          <div className="bg-card overflow-hidden rounded-2xl">
            <Image
              src={HERO_IMAGE}
              alt={t("landing.hero_image_alt")}
              width={2880}
              height={1800}
              priority
              sizes="(max-width: 1024px) 100vw, 1152px"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
