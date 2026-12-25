"use client"

import { ChevronDown, Globe, Languages } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLocale } from "@/i18n/use-locale"
import { cn } from "@/lib/utils"

/**
 * Language switcher fed by the DB locale registry (enabled rows, switcher
 * order) through the I18nProvider context — Laravel's `useLocale()` +
 * `i18n.locales` shared prop. `icon` is the app/admin topbar button;
 * `marketing` is the LandingLayout.jsx:126-150 Globe + code pill. Both hide
 * themselves when fewer than two locales are enabled.
 */
export function LocaleSwitcher({
  variant = "icon",
  className,
}: {
  variant?: "icon" | "marketing"
  className?: string
}) {
  const { locale, locales, setLocale, pending } = useLocale()
  if (locales.length < 2) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "marketing" ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label="Change language"
            disabled={pending}
            className={cn("hidden items-center gap-1.5 rounded-full sm:inline-flex", className)}
          >
            <Globe className="h-4 w-4" />
            <span>{locale.toUpperCase()}</span>
            <ChevronDown className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Change language"
            disabled={pending}
            className={className}
          >
            <Languages className="h-5 w-5" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((l) => (
          <DropdownMenuItem
            key={l.code}
            onClick={() => setLocale(l.code)}
            className={cn("gap-2", l.code === locale && "bg-accent font-medium")}
          >
            {l.flag && <span>{l.flag}</span>}
            <span>{l.native_name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
