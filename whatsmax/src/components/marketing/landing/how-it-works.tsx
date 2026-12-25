import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SectionHeading } from "./section-heading"

/** Three numbered steps — Welcome.jsx HowItWorksSection. */
export function HowItWorks({
  badge,
  title,
  subtitle,
  steps,
  ctaLabel,
}: {
  badge?: string
  title: string
  subtitle?: string
  steps: { title: string; desc: string }[]
  ctaLabel: string
}) {
  if (steps.length === 0) return null
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <SectionHeading badge={badge} title={title} subtitle={subtitle} />
      <div className="relative mt-16">
        {/* The connecting rule sits behind the numbered discs on wide screens. */}
        <span
          aria-hidden
          className="bg-brand-gradient-soft absolute top-7 right-[16%] left-[16%] hidden h-px lg:block"
        />
        <ol className="grid gap-10 lg:grid-cols-3">
          {steps.map((step, i) => (
            <li key={`${step.title}-${i}`} data-reveal-on-scroll className="relative text-center">
              <span className="bg-brand-gradient text-primary-foreground font-display ring-background mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold shadow-lg ring-4">
                {i + 1}
              </span>
              <h3 className="font-display text-lg font-bold tracking-tight">{step.title}</h3>
              <p className="text-muted-foreground mx-auto mt-2 max-w-xs text-sm leading-relaxed">
                {step.desc}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-14 text-center">
        <Button asChild size="lg" className="rounded-full px-7 text-base">
          <Link href="/register">
            {ctaLabel}
            <ArrowRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </section>
  )
}
