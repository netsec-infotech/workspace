import { SectionHeading } from "./section-heading"
import { LandingIcon } from "./icons"

export interface IconCard {
  icon: string
  title: string
  desc: string
}

/**
 * Icon + title + description cards. Shared by the Features (9), Why us (6)
 * and Security (4) sections of Welcome.jsx, which differ only in copy, count
 * and column count.
 */
export function IconGrid({
  id,
  badge,
  title,
  subtitle,
  items,
  columns = 3,
  centered = false,
  tone = "page",
}: {
  id?: string
  badge?: string
  title: string
  subtitle?: string
  items: IconCard[]
  columns?: 3 | 4
  /** Centre the icon and text in each card (the security section). */
  centered?: boolean
  tone?: "page" | "muted"
}) {
  if (items.length === 0) return null
  const cols = columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"
  return (
    <section
      id={id}
      className={tone === "muted" ? "bg-muted border-border scroll-mt-20 border-y" : "scroll-mt-20"}
    >
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionHeading badge={badge} title={title} subtitle={subtitle} />
        <ul className={`mt-14 grid gap-5 ${cols}`}>
          {items.map((item, i) => (
            <li
              key={`${item.title}-${i}`}
              data-reveal-on-scroll
              className={`bg-card border-border hover:border-primary/40 rounded-3xl border p-7 transition-colors ${
                centered ? "flex flex-col items-center text-center" : "flex gap-4"
              }`}
            >
              <span className="bg-brand-gradient-soft text-brand flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                <LandingIcon slug={item.icon} className="h-6 w-6" />
              </span>
              <div className={centered ? "mt-4" : ""}>
                <h3 className="font-display text-lg font-bold tracking-tight">{item.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{item.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
