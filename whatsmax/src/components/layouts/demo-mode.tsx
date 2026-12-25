"use client"

import { createContext, useContext, useEffect } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"

/**
 * Client half of demo mode (APP_DEMO_MODE) — the counterpart of Laravel's
 * shared `demo_mode` Inertia prop plus the global `invalid` handler in app.jsx.
 *
 * Demo mode is a fully-browsable showcase: every button stays clickable and all
 * data stays editable. A write goes to the server, is blocked there by the demo
 * middleware / guardDemo() with a 403 `{ code: "demo_mode" }`, and is surfaced
 * to the user as a toast by DemoFetchNotice — so nothing changes, and the user
 * is told why.
 */
const DemoModeContext = createContext(false)

export function DemoModeProvider({
  demoMode,
  children,
}: {
  demoMode: boolean
  children: React.ReactNode
}) {
  return (
    <DemoModeContext.Provider value={demoMode}>
      {demoMode && <DemoFetchNotice />}
      {children}
    </DemoModeContext.Provider>
  )
}

export function useDemoMode(): boolean {
  return useContext(DemoModeContext)
}

/**
 * Wraps window.fetch once so any 403 carrying `code: "demo_mode"` raises a
 * toast, no matter which client component made the call. Laravel got this for
 * free from Inertia's single request pipeline; the port's client components all
 * call fetch() directly, so the patch goes on fetch itself.
 *
 * The response is cloned before reading, and passed through untouched — callers
 * still see the same 403 and run their own error handling.
 */
function DemoFetchNotice() {
  const { t } = useTranslation()

  useEffect(() => {
    if (typeof window === "undefined") return
    const original = window.fetch
    // Survives a re-mount in React strict mode: only patch once.
    if ((original as { __demoPatched?: boolean }).__demoPatched) return

    const patched: typeof window.fetch = async (...args) => {
      const res = await original(...args)
      if (res.status === 403) {
        try {
          const body = await res.clone().json()
          if (body?.code === "demo_mode") {
            toast.error(body.message || t("demo.banner"))
          }
        } catch {
          // Not JSON — an ordinary 403, nothing to announce.
        }
      }
      return res
    }
    ;(patched as { __demoPatched?: boolean }).__demoPatched = true
    window.fetch = patched

    return () => {
      window.fetch = original
    }
  }, [t])

  return null
}

/**
 * Demo notice pinned to the bottom of the viewport (ClientLayout.jsx /
 * AdminLayout.jsx). Renders nothing outside demo mode.
 */
export function DemoBanner() {
  const demoMode = useDemoMode()
  const { t } = useTranslation()
  if (!demoMode) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-center justify-center gap-2 bg-amber-500/90 px-4 py-2 text-sm font-medium text-amber-950">
      <span>{t("demo.banner")}</span>
    </div>
  )
}
