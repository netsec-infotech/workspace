import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { AuthAside } from "@/components/auth/auth-aside"
import { BrandLogo } from "@/components/brand/brand-mark"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"

/**
 * Split auth shell: the form on the page surface, the brand on an ink panel
 * beside it. Below `lg` the panel drops out and the form column is the page.
 */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Name and logo follow Admin → Settings → General.
  const [branding, { t }] = await Promise.all([getBranding(), getT()])
  return (
    <div className="auth-surface grid min-h-[100dvh] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="marketing-glow relative isolate flex flex-col overflow-hidden px-4 py-6 sm:px-8 lg:px-12">
        <header className="relative flex items-center justify-between">
          <Link href="/" aria-label={t("auth.home_link_aria", { name: branding.appName })}>
            <BrandLogo name={branding.appName} logoUrl={branding.logoUrl} />
          </Link>
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("auth.back_to_website")}
          </Link>
        </header>

        <main className="relative flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </main>

        <footer className="text-muted-foreground relative text-center text-xs lg:text-left">
          &copy; {new Date().getFullYear()} {branding.appName}. {t("nav.all_rights_reserved")}
        </footer>
      </div>

      <AuthAside />
    </div>
  )
}
