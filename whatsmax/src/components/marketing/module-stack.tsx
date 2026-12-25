import Link from "next/link"
import Image from "next/image"
import { ArrowRight } from "lucide-react"
import { getT } from "@/lib/t"

/**
 * Sticky-stack of the five product modules. Each card pins to the top of the
 * viewport and the next one slides over it, so the reader walks the platform
 * one surface at a time instead of scrolling a flat feature list.
 *
 * Position: `sticky` only, no scroll listener and no JS. The offset accounts
 * for the sticky header (5rem) plus breathing room.
 *
 * The shots are the product screenshots from the buyer docs
 * (documentations/cloud-docs/.vuepress/public/images/screenshots, 2880×1800),
 * copied into public/marketing.
 */
const MODULES = [
  { slug: "inbox", href: "/use-cases", image: "/marketing/app-inbox.png" },
  { slug: "whatsapp", href: "/integrations", image: "/marketing/app-channel-setup.png" },
  { slug: "ai", href: "/use-cases", image: "/marketing/app-chatbots.png" },
  { slug: "campaigns", href: "/pricing", image: "/marketing/app-campaigns.png" },
  { slug: "automation", href: "/use-cases", image: "/marketing/app-automations.png" },
]

export async function ModuleStack() {
  const { t } = await getT()
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <h2 className="font-display text-3xl leading-tight font-bold tracking-tight text-balance md:text-5xl">
          {t("module_stack.title")}
        </h2>
        <span aria-hidden className="bg-brand-gradient mt-5 h-1 w-16 rounded-full" />
        <p className="text-muted-foreground mt-4 text-base leading-relaxed text-pretty md:text-lg">
          {t("module_stack.subtitle")}
        </p>
      </div>

      <div className="mt-14">
        {MODULES.map((module, index) => (
          <article
            key={module.slug}
            className="border-border bg-card sticky top-24 mb-8 overflow-hidden rounded-3xl border shadow-ink/10 shadow-xl last:mb-0"
            style={{ top: `calc(6rem + ${index * 0.75}rem)` }}
          >
            <div className="grid items-center gap-0 lg:grid-cols-2">
              <div className="order-2 p-7 sm:p-10 lg:order-1 lg:p-14">
                <span className="bg-accent text-accent-foreground inline-block rounded-full px-3.5 py-1 text-[10px] font-bold tracking-widest uppercase">
                  {t(`module_stack.${module.slug}_tag`)}
                </span>
                <h3 className="font-display mt-5 text-2xl leading-tight font-bold tracking-tight text-balance md:text-4xl">
                  {t(`module_stack.${module.slug}_title`)}
                </h3>
                <p className="text-muted-foreground mt-4 max-w-md text-sm leading-relaxed md:text-base">
                  {t(`module_stack.${module.slug}_desc`)}
                </p>
                <Link
                  href={module.href}
                  className="text-brand hover:text-brand/80 mt-7 inline-flex items-center gap-2 text-sm font-semibold transition-colors"
                >
                  {t("module_stack.explore")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="order-1 h-56 sm:h-72 lg:order-2 lg:h-[26rem]">
                <Image
                  src={module.image}
                  alt={t(`module_stack.${module.slug}_title`)}
                  width={2880}
                  height={1800}
                  sizes="(max-width: 1024px) 100vw, 640px"
                  className="h-full w-full object-cover object-left"
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
