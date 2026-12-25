import { Star } from "lucide-react"
import { getT } from "@/lib/t"
import { SectionHeading } from "./section-heading"

export interface Testimonial {
  name: string
  role: string
  text: string
  avatar: string
}

function StarRating({ label }: { label: string }) {
  return (
    <div className="flex gap-0.5" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className="fill-brand-alt text-brand-alt h-4 w-4" aria-hidden />
      ))}
    </div>
  )
}

/** Testimonial cards — Welcome.jsx TestimonialsSection (also used on /pricing). */
export async function Testimonials({
  badge,
  title,
  subtitle,
  items,
  tone = "muted",
}: {
  badge?: string
  title: string
  subtitle?: string
  items: Testimonial[]
  tone?: "page" | "muted"
}) {
  if (items.length === 0) return null
  const { t } = await getT()
  return (
    <section className={tone === "muted" ? "bg-muted border-border border-y" : undefined}>
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionHeading badge={badge} title={title} subtitle={subtitle} />
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, i) => (
            <li
              key={`${item.name}-${i}`}
              data-reveal-on-scroll
              className="bg-card border-border flex flex-col gap-4 rounded-3xl border p-7"
            >
              <StarRating label={t("landing.five_stars")} />
              <blockquote className="flex-1 text-sm leading-relaxed md:text-base">
                &ldquo;{item.text}&rdquo;
              </blockquote>
              <figcaption className="border-border flex items-center gap-3 border-t pt-4">
                {item.avatar ? (
                  // Admin-supplied URL on any host: next/image cannot know its loader.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span
                    aria-hidden
                    className="bg-brand-gradient text-primary-foreground flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                  >
                    {item.name.charAt(0)}
                  </span>
                )}
                <div>
                  <p className="text-sm font-semibold">{item.name}</p>
                  <p className="text-muted-foreground text-xs">{item.role}</p>
                </div>
              </figcaption>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
