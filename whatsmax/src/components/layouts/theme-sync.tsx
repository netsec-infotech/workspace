"use client"

import { useEffect } from "react"
import { useTheme } from "next-themes"

/**
 * Applies the theme stored on the user row (`users.theme`) when the app shell
 * loads, so a preference saved on one device follows the account — the read
 * half of ThemeController. Runs once per mount; later toggles win.
 */
export function ThemeSync({ theme }: { theme: string | null | undefined }) {
  const { setTheme } = useTheme()
  useEffect(() => {
    if (theme === "light" || theme === "dark") setTheme(theme)
    // Only on mount / when the stored preference changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme])
  return null
}
