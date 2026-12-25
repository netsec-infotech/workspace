import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { BrandLogo } from "@/components/brand/brand-mark"
import { prisma } from "@/lib/db"
import { brandify, getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"

type FooterLink = { href: string; label: string }
type FooterColumn = { titleKey: string; links: { href: string; labelKey: string }[] }

const BASE_COLUMNS: FooterColumn[] = [
  {
    titleKey: "footer.col_product",
    links: [
      { href: "/use-cases", labelKey: "nav.use_cases" },
      { href: "/integrations", labelKey: "nav.integrations" },
      { href: "/pricing", labelKey: "nav.pricing" },
    ],
  },
  {
    titleKey: "footer.col_company",
    links: [
      { href: "/about", labelKey: "footer.about_us" },
      { href: "/contact", labelKey: "nav.contact" },
      { href: "/faq", labelKey: "nav.faq" },
    ],
  },
  {
    titleKey: "footer.col_account",
    links: [
      { href: "/login", labelKey: "nav.login" },
      { href: "/register", labelKey: "footer.create_account" },
    ],
  },
]

const COLUMN_GRID: Record<number, string> = {
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
}

/**
 * Published CMS pages become the "Legal" column. Querying instead of
 * hardcoding /p/privacy-policy keeps the footer free of dead links on
 * installs that have not created those pages yet.
 */
async function getLegalLinks(brandName: string): Promise<FooterLink[]> {
  try {
    const pages = await prisma.cmsPage.findMany({
      where: { published: true },
      select: { slug: true, title: true },
      orderBy: { title: "asc" },
      take: 5,
    })
    // Titles carry the `:brand` token just like the page body does
    // (CmsPageController resolves it on render).
    return pages.map((page) => ({
      href: `/p/${page.slug}`,
      label: brandify(page.title, brandName) ?? page.title,
    }))
  } catch {
    return []
  }
}

export async function SiteFooter() {
  const { t } = await getT()
  const branding = await getBranding()
  const legal = await getLegalLinks(branding.appName)
  const columns: { title: string; links: FooterLink[] }[] = BASE_COLUMNS.map((column) => ({
    title: t(column.titleKey),
    links: column.links.map((link) => ({ href: link.href, label: t(link.labelKey) })),
  }))
  // CMS page titles are authored per install, so they are never translated here.
  if (legal.length) columns.push({ title: t("footer.col_legal"), links: legal })

  return (
    <footer className="bg-ink text-ink-foreground mt-auto">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-[1.15fr_2fr]">
          <div className="max-w-sm">
            <BrandLogo
              name={branding.appName}
              logoUrl={branding.logoUrl}
              nameClassName="text-white"
            />
            <p className="text-ink-muted mt-5 text-sm leading-relaxed">{t("footer.tagline")}</p>
            {/* The ink panel is dark in both themes, and the source mint is at
                least 7.5:1 on it, so the link takes the brand colour verbatim. */}
            <Link
              href="/register"
              className="text-ink-accent hover:text-ink-accent/80 mt-6 inline-flex items-center gap-2 text-sm font-semibold transition-colors"
            >
              {t("footer.get_started")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className={`grid grid-cols-2 gap-8 ${COLUMN_GRID[columns.length] ?? "sm:grid-cols-3"}`}>
            {columns.map((column) => (
              <div key={column.title}>
                <h2 className="text-ink-muted text-xs font-bold tracking-widest uppercase">
                  {column.title}
                </h2>
                <ul className="mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-ink-foreground text-sm transition-colors hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 border-t border-white/10 pt-8">
          <p className="text-ink-muted text-sm">
            {t("footer.copyright", { year: new Date().getFullYear(), name: branding.appName })}
          </p>
        </div>
      </div>
    </footer>
  )
}
