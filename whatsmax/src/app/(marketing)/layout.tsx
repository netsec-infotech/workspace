import { SiteHeader } from "@/components/marketing/site-header"
import { SiteFooter } from "@/components/marketing/site-footer"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { getPublicLanding } from "@/modules/marketing/landing-service"
import { lv, resolveNavLink } from "@/modules/marketing/landing-settings"

/**
 * Public site shell — the port of Layouts/LandingLayout.jsx. `marketing-surface`
 * swaps the neutral app tokens for the brand palette and typography (see
 * globals.css); the signed-in app and admin keep their own look.
 *
 * Name and logo come from Admin → Settings → General; the two navbar buttons
 * (label, and a static URL instead of the app's own route) from Site content →
 * Navbar.
 */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const [branding, landing, { t }] = await Promise.all([getBranding(), getPublicLanding(), getT()])

  return (
    <div className="marketing-surface relative flex min-h-screen flex-col">
      <SiteHeader
        appName={branding.appName}
        logoUrl={branding.logoUrl}
        signIn={resolveNavLink(landing, "signin", "/login", t("nav.login"))}
        getStarted={resolveNavLink(landing, "getstarted", "/register", t("pricing.get_started"))}
        announcement={lv(landing, "hero_badge")}
      />
      {/* Pulled up under the sticky header so each page's hero backdrop runs
          behind it; the heroes add the header height back as top padding. */}
      <main className="-mt-18 flex-1 lg:-mt-20">{children}</main>
      <SiteFooter />
    </div>
  )
}
