"use client"

import { useState } from "react"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider } from "next-themes"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { I18nProvider } from "@/i18n/I18nProvider"
import type { Messages } from "@/i18n/messages"
import type { LocaleInfo } from "@/i18n/config"
import { DemoModeProvider } from "@/components/layouts/demo-mode"

export function Providers({
  locale,
  messages,
  locales,
  isRtl,
  demoMode = false,
  children,
}: {
  locale: string
  messages: Messages
  /** Enabled locales from the registry — feeds the language switchers. */
  locales?: LocaleInfo[]
  isRtl?: boolean
  /** APP_DEMO_MODE (HandleInertiaRequests shares it as the `demo_mode` prop). */
  demoMode?: boolean
  children: React.ReactNode
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
        },
      })
  )

  return (
    <SessionProvider>
      <I18nProvider locale={locale} messages={messages} locales={locales} isRtl={isRtl}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <QueryClientProvider client={queryClient}>
            <DemoModeProvider demoMode={demoMode}>
              <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
            </DemoModeProvider>
            <Toaster richColors closeButton position="top-right" />
          </QueryClientProvider>
        </ThemeProvider>
      </I18nProvider>
    </SessionProvider>
  )
}
