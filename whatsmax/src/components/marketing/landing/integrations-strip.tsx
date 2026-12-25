import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { BrandLogo } from "@/components/ui/brand-logo"

/**
 * Home-page integrations strip — Welcome.jsx IntegrationsStripSection. The
 * chips are the first twelve names from the Integrations page categories, so
 * the strip and the page can never disagree.
 */
export function IntegrationsStrip({
  title,
  subtitle,
  names,
}: {
  title: string
  subtitle?: string
  names: string[]
}) {
  return (
    <section className="bg-muted border-border border-y">
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
        <h2 className="font-display text-2xl leading-tight font-bold tracking-tight text-balance md:text-3xl">
          {title}
        </h2>
        {subtitle && (
          <p className="text-muted-foreground mx-auto mt-3 max-w-2xl text-base leading-relaxed text-pretty">
            {subtitle}
          </p>
        )}
        {names.length > 0 && (
          <ul className="mt-10 flex flex-wrap items-center justify-center gap-3">
            {names.map((name, i) => (
              <li
                key={`${name}-${i}`}
                className="bg-card border-border inline-flex items-center gap-2.5 rounded-full border py-1.5 pr-4 pl-1.5 text-sm font-medium"
              >
                <BrandLogo brand={name} size="sm" className="rounded-full" />
                {name}
              </li>
            ))}
          </ul>
        )}
        <Link
          href="/integrations"
          className="text-brand hover:text-brand/80 mt-10 inline-flex items-center gap-2 text-sm font-semibold transition-colors"
        >
          View all integrations
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  )
}
