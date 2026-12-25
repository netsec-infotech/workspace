import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getT } from "@/lib/t"
import { ContactForm } from "@/components/marketing/contact-form"

/**
 * Closing block: the conversion pitch on a brand-gradient panel that hands off
 * into the dark footer, with the contact form beside it for buyers who want to talk first.
 */
export async function LandingCta({
  title,
  subtitle,
  ctaPrimary,
  ctaSecondary,
}: {
  title: string
  subtitle: string
  ctaPrimary: string
  /** `cta_secondary` — links to /contact, as in Welcome.jsx CtaSection. */
  ctaSecondary?: string
}) {
  const { t } = await getT()
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <div className="grid items-stretch gap-8 lg:grid-cols-[1fr_1fr]">
        {/* Text on the gradient is the primary foreground throughout: it holds
            11.4:1 on the mint end and 4.8:1 on the teal end, which white and a
            muted grey both cannot. The button inverts to the ink panel colour
            so it does not disappear into its own ground. */}
        <div className="bg-brand-gradient text-primary-foreground relative isolate overflow-hidden rounded-3xl p-8 shadow-xl shadow-ink/15 sm:p-12 lg:p-14">
          <div className="relative flex h-full flex-col justify-center">
            <h2 className="font-display max-w-md text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl">
              {title}
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-pretty">
              {subtitle}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              {ctaPrimary && (
                <Button
                  asChild
                  size="lg"
                  className="bg-ink text-ink-foreground rounded-full bg-none px-7 text-base hover:brightness-110"
                >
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
                  className="border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10 rounded-full bg-transparent px-7 text-base"
                >
                  <Link href="/contact">{ctaSecondary}</Link>
                </Button>
              )}
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-display text-2xl leading-tight font-bold tracking-tight md:text-3xl">
            {t("landing.cta_talk_title")}
          </h3>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed md:text-base">
            {t("landing.cta_talk_subtitle")}
          </p>
          <div className="mt-6">
            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  )
}
