import type { Metadata, Viewport } from "next"
import { DM_Sans, Geist, Geist_Mono, Outfit, Playfair_Display } from "next/font/google"
import "./globals.css"
import { Providers } from "@/components/providers"
import { getLocaleInfo } from "@/i18n/get-locale"
import { getMessages } from "@/i18n/messages"
import { env } from "@/lib/env"
import { brandingHead, getBranding } from "@/lib/branding"

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

// Outfit is the display face for admin headings and the brand wordmark; the
// app keeps Geist for everything else.
const outfitDisplay = Outfit({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700"],
})

// Marketing-only pair: Playfair Display carries the headlines, DM Sans the body
// copy. `.marketing-surface` and `.auth-surface` point --font-display /
// --font-body at these.
const playfairDisplay = Playfair_Display({
  variable: "--font-marketing-display",
  subsets: ["latin"],
  weight: ["600", "700"],
})
const dmSansBody = DM_Sans({
  variable: "--font-marketing-body",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
})

/**
 * Title, description and icons follow the admin's branding (Settings → General),
 * the way Laravel's BrandingServiceProvider rewrites `config('app.name')` and
 * app.blade.php swaps the favicon link. With no uploaded favicon the shipped
 * brand icons are used: SVG for modern browsers, .ico for legacy, PNG for iOS.
 */
export async function generateMetadata(): Promise<Metadata> {
  const branding = await getBranding()
  return {
    // Needed for the share card: og:image must be an absolute URL.
    metadataBase: new URL(env.appUrl),
    title: { default: branding.appName, template: `%s · ${branding.appName}` },
    description: branding.tagline,
    applicationName: branding.appName,
    icons: branding.faviconUrl
      ? { icon: branding.faviconUrl, shortcut: branding.faviconUrl, apple: branding.faviconUrl }
      : {
          icon: [
            { url: "/brand/icon.svg", type: "image/svg+xml" },
            { url: "/favicon.ico", sizes: "any" },
          ],
          apple: "/brand/apple-icon.png",
        },
    twitter: { card: "summary_large_image" },
  }
}

/** Browser chrome follows the page background in each theme, not the brand mint. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f4f4" },
    { media: "(prefers-color-scheme: dark)", color: "#162c2f" },
  ],
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // SetLocale middleware: user → workspace → cookie → Accept-Language →
  // DB default, RTL from the locales row (HandleInertiaRequests shares dir).
  const { locale, dir, isRtl, locales } = await getLocaleInfo()
  const messages = await getMessages(locale)
  // Palette + font override ship in the initial HTML — applying them from JS
  // after hydration would flash the default palette on every page load
  // (app.blade.php:70-76). Empty when the admin never chose a colour or font.
  const head = brandingHead(await getBranding())

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${geistSans.variable} ${geistMono.variable} ${outfitDisplay.variable} ${playfairDisplay.variable} ${dmSansBody.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {head.fontHref && (
          <>
            <link rel="preconnect" href="https://fonts.bunny.net" />
            <link rel="stylesheet" href={head.fontHref} />
          </>
        )}
        {head.css && <style id="brand-theme" dangerouslySetInnerHTML={{ __html: head.css }} />}
      </head>
      <body className="bg-background text-foreground min-h-full">
        <Providers
          locale={locale}
          messages={messages}
          locales={locales}
          isRtl={isRtl}
          demoMode={env.demoMode}
        >
          {children}
        </Providers>
      </body>
    </html>
  )
}
