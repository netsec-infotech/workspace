"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"

type Provider = "google" | "github" | "microsoft"

/** Brand names (Login.jsx PROVIDERS) — interpolated into `auth.continue_with`. */
const PROVIDER_NAMES: Record<Provider, string> = {
  google: "Google",
  github: "GitHub",
  microsoft: "Microsoft",
}

function ProviderIcon({ provider }: { provider: Provider }) {
  switch (provider) {
    case "google":
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path
            fill="#4285F4"
            d="M23.06 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h6.2a5.3 5.3 0 0 1-2.3 3.48v2.9h3.72c2.18-2 3.44-4.96 3.44-8.39Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.12 0 5.74-1.03 7.65-2.8l-3.73-2.9c-1.03.7-2.36 1.1-3.92 1.1-3.01 0-5.57-2.03-6.48-4.77H1.66v2.99A11.99 11.99 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.52 14.63a7.2 7.2 0 0 1 0-4.6V7.04H1.66a12 12 0 0 0 0 10.58l3.86-2.99Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.7 0 3.22.58 4.42 1.72l3.3-3.3C17.73 1.2 15.12 0 12 0 7.3 0 3.25 2.69 1.66 6.62l3.86 2.99C6.43 6.78 8.99 4.75 12 4.75Z"
          />
        </svg>
      )
    case "github":
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
          <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7 0-.7 0-.7 1.2 0 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2 0-.4-.5-1.6.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17 5 18 5.3 18 5.3c.7 1.6.2 2.8.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z" />
        </svg>
      )
    case "microsoft":
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path fill="#F25022" d="M1 1h10v10H1z" />
          <path fill="#7FBA00" d="M13 1h10v10H13z" />
          <path fill="#00A4EF" d="M1 13h10v10H1z" />
          <path fill="#FFB900" d="M13 13h10v10H13z" />
        </svg>
      )
  }
}

export function SocialButtons({ providers }: { providers: Provider[] }) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<Provider | null>(null)
  if (!providers.length) return null

  return (
    <div className="space-y-5">
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        {t("auth.or_continue_with")}
        <span className="bg-border h-px flex-1" />
      </div>
      <div className="grid gap-2">
        {providers.map((p) => (
          <a
            key={p}
            href={`/api/auth/oauth/${p}/redirect`}
            onClick={() => setPending(p)}
            aria-disabled={pending !== null}
            data-auth-social
            className="border-input bg-card hover:bg-accent hover:text-accent-foreground inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium shadow-xs transition-colors active:scale-[0.99] aria-disabled:pointer-events-none aria-disabled:opacity-60"
          >
            <ProviderIcon provider={p} />
            {pending === p
              ? t("auth.redirecting")
              : t("auth.continue_with", { provider: PROVIDER_NAMES[p] })}
          </a>
        ))}
      </div>
    </div>
  )
}
