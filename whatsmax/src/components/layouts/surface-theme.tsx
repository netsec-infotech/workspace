"use client"

import { useEffect } from "react"

/**
 * Mirrors a surface class onto `document.body` for as long as the area is
 * mounted.
 *
 * Radix renders dropdowns, dialogs, sheets and toasts through a portal
 * attached to `body`, which sits outside the layout wrapper. Without this the
 * panel would be branded but every overlay would fall back to the neutral app
 * palette. The wrapper still carries the class too, so the main UI is branded
 * server-side and only overlays depend on hydration.
 */
export function SurfaceTheme({ name }: { name: string }) {
  useEffect(() => {
    document.body.classList.add(name)
    return () => document.body.classList.remove(name)
  }, [name])

  return null
}
