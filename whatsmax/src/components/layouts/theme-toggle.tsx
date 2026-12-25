"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { useTranslation } from "react-i18next"

/**
 * Light/dark switch. Besides next-themes' localStorage, the choice is posted to
 * POST /api/theme so it lands on `users.theme` for a signed-in user
 * (ThemeController::update); guests are silently ignored there.
 */
export function ThemeToggle() {
  const { t } = useTranslation()
  const { resolvedTheme, setTheme } = useTheme()
  // True only after hydration, so the icon never mismatches the server render.
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  function toggle() {
    const next = resolvedTheme === "dark" ? "light" : "dark"
    setTheme(next)
    void fetch("/api/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
      keepalive: true,
    }).catch(() => {})
  }

  return (
    <Button variant="ghost" size="icon" aria-label={t("topbar.switch_theme")} title={t("topbar.switch_theme")} onClick={toggle}>
      {mounted && resolvedTheme === "dark" ? (
        <Sun className="h-5 w-5" />
      ) : (
        <Moon className="h-5 w-5" />
      )}
    </Button>
  )
}
