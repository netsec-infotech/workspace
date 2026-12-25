import { Badge } from "@/components/ui/badge"

/**
 * Shared marketing page hero with a soft gradient backdrop, eyebrow badge,
 * headline and subtitle. Matches the landing page's centered, gradient style.
 */
export function MarketingHero({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  children?: React.ReactNode
}) {
  return (
    <section className="marketing-glow border-border relative isolate overflow-hidden border-b pt-18 lg:pt-20">
      <div className="relative mx-auto max-w-3xl px-4 py-20 text-center sm:py-24">
        {eyebrow && (
          <Badge
            variant="secondary"
            className="bg-accent text-accent-foreground mb-4 rounded-full px-3.5 py-1 text-[10px] font-bold tracking-widest uppercase"
          >
            {eyebrow}
          </Badge>
        )}
        <h1 className="font-display text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty">
            {subtitle}
          </p>
        )}
        <span aria-hidden className="bg-brand-gradient mx-auto mt-7 block h-1 w-16 rounded-full" />
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  )
}
