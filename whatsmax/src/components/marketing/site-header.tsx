"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { BrandMark } from "@/components/brand/brand-mark"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/layouts/theme-toggle"
import { LocaleSwitcher } from "@/components/layouts/locale-switcher"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  // LandingLayout.jsx NAV_LINKS: the logo is the way home, the first link jumps
  // to the features section.
  { href: "/#features", labelKey: "nav.features" },
  { href: "/use-cases", labelKey: "nav.use_cases" },
  { href: "/integrations", labelKey: "nav.integrations" },
  { href: "/pricing", labelKey: "nav.pricing" },
  { href: "/faq", labelKey: "nav.faq" },
  { href: "/contact", labelKey: "nav.contact" },
]

export interface HeaderLink {
  label: string
  href: string
  /** A static admin URL leaves the app, so it renders as a plain anchor. */
  external: boolean
}

/**
 * Rendered as the child of `<Button asChild>`, so every prop the slot merges in
 * (className, ref, handlers) is forwarded to the element.
 */
function HeaderAnchor({
  link,
  children,
  ...props
}: { link: HeaderLink } & Omit<React.ComponentProps<"a">, "href">) {
  return link.external ? (
    <a href={link.href} {...props}>
      {children}
    </a>
  ) : (
    <Link href={link.href} {...props}>
      {children}
    </Link>
  )
}

/**
 * Marketing header: a slim announcement rail plus a sticky navigation bar that
 * starts transparent over the hero and condenses into a floating glass pill
 * once the page scrolls, so the hero artwork is never boxed in by a hard bar.
 * The outer header keeps a fixed height so the condense never shifts layout.
 */
export function SiteHeader({
  appName,
  logoUrl,
  signIn,
  getStarted,
  announcement,
}: {
  appName: string
  /** Uploaded logo (Admin → Settings → General); replaces the mark + wordmark. */
  logoUrl?: string | null
  /**
   * Navbar buttons — label and target come from Site content → Navbar, and the
   * layout falls back to the translated default, so both arrive resolved here.
   */
  signIn: HeaderLink
  getStarted: HeaderLink
  /** The rail above the bar — the landing hero badge. Hidden when blank. */
  announcement?: string
}) {
  const { t } = useTranslation()
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // The open mobile menu needs the bar solid too, or it hangs off a transparent header.
  const solid = scrolled || menuOpen

  // IntersectionObserver on a zero-height sentinel instead of a scroll
  // listener: the callback only fires when the header crosses the threshold.
  useEffect(() => {
    const sentinel = document.getElementById("marketing-scroll-sentinel")
    if (!sentinel) return
    const observer = new IntersectionObserver(
      ([entry]) => setScrolled(!entry.isIntersecting),
      { rootMargin: "0px" }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div id="marketing-scroll-sentinel" aria-hidden className="absolute top-0 h-px w-full" />

      {announcement && (
        <div className="bg-primary text-primary-foreground relative z-50 hidden w-full py-2 text-center text-sm font-medium lg:block">
          {announcement}
        </div>
      )}

      <header className="sticky top-0 z-40 flex h-18 w-full items-center px-3 sm:px-5 lg:h-20">
        <div
          className={cn(
            "mx-auto flex w-full items-center justify-between gap-6 rounded-full border transition-all duration-300 ease-out",
            solid
              ? "bg-background/85 border-border/70 h-14 max-w-5xl px-3 shadow-lg shadow-black/[0.08] backdrop-blur-xl backdrop-saturate-150 sm:px-4 lg:h-15"
              : "h-full max-w-7xl border-transparent bg-transparent px-1 sm:px-1 lg:px-3"
          )}
        >
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            {logoUrl ? (
              // Storage backends vary, so next/image's loader cannot cover them.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={appName}
                className={cn(
                  "w-auto max-w-[180px] object-contain transition-all duration-300",
                  solid ? "h-8" : "h-9"
                )}
              />
            ) : (
              <>
                <BrandMark
                  className={cn("transition-all duration-300", solid ? "h-8 w-8" : "h-9 w-9")}
                />
                <span className="font-display text-xl font-bold tracking-tight">{appName}</span>
              </>
            )}
          </Link>

          <nav className="hidden items-center gap-1 text-[15px] lg:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-full px-3.5 py-1.5 font-medium transition-colors",
                  pathname === link.href
                    ? "bg-brand/10 text-brand"
                    : "text-foreground/75 hover:bg-foreground/5 hover:text-foreground"
                )}
              >
                {t(link.labelKey)}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {/* LandingLayout.jsx:126-150 — shown only when >1 locale is enabled. */}
            <LocaleSwitcher variant="marketing" />
            <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
              <HeaderAnchor link={signIn}>{signIn.label}</HeaderAnchor>
            </Button>
            <Button asChild size="sm" className="rounded-full px-5">
              <HeaderAnchor link={getStarted}>{getStarted.label}</HeaderAnchor>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full lg:hidden"
              aria-label={menuOpen ? t("common.close_menu") : t("open_menu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {menuOpen && (
          <nav className="bg-background/95 border-border/70 absolute inset-x-3 top-full rounded-3xl border px-5 pt-2 pb-5 shadow-xl shadow-black/10 backdrop-blur-xl sm:inset-x-5 lg:hidden">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "border-border/70 block border-b py-3 text-base font-medium last:border-b-0",
                  pathname === link.href ? "text-brand" : "text-foreground/80"
                )}
              >
                {t(link.labelKey)}
              </Link>
            ))}
            <Button asChild variant="outline" className="mt-5 w-full rounded-full">
              <HeaderAnchor link={signIn} onClick={() => setMenuOpen(false)}>
                {signIn.label}
              </HeaderAnchor>
            </Button>
          </nav>
        )}
      </header>
    </>
  )
}
