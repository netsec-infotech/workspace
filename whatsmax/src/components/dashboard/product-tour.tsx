"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { useTranslation } from "react-i18next"
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * First-run product tour — port of Components/ProductTour.jsx. Shown once, to
 * an account created in the last few minutes (`first_run`), and never again
 * after it is dismissed (localStorage, same key as the Laravel app).
 */

const STORAGE_KEY = "product_tour_dismissed"

const STEPS = [
  { id: "welcome", titleKey: "ui.tour_welcome_title", descKey: "ui.tour_welcome_desc" },
  { id: "inbox", titleKey: "ui.tour_inbox_title", descKey: "ui.tour_inbox_desc" },
  { id: "campaigns", titleKey: "ui.tour_campaigns_title", descKey: "ui.tour_campaigns_desc" },
  { id: "automation", titleKey: "ui.tour_automation_title", descKey: "ui.tour_automation_desc" },
  { id: "ai", titleKey: "ui.tour_ai_title", descKey: "ui.tour_ai_desc" },
  { id: "done", titleKey: "ui.tour_done_title", descKey: "ui.tour_done_desc" },
] as const

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}

/** Whether the tour was dismissed before. Reads as "dismissed" on the server so SSR never shows it. */
function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null
  } catch {
    // Storage blocked (private mode): skip the tour rather than nag on every load.
    return true
  }
}

export function ProductTour({ show, appName }: { show: boolean; appName: string }) {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const [closed, setClosed] = useState(false)
  const dismissedBefore = useSyncExternalStore(subscribe, readDismissed, () => true)
  const visible = show && !closed && !dismissedBefore

  useEffect(() => {
    if (!visible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [visible])

  function dismiss() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1")
    } catch {
      // ignore
    }
    setClosed(true)
  }

  if (!visible) return null

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center px-4 pb-8 sm:items-center">
      <div className="pointer-events-auto absolute inset-0 bg-black/30" onClick={dismiss} aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-tour-title"
        className="bg-popover text-popover-foreground shadow-soft-lg pointer-events-auto relative w-full max-w-sm space-y-4 rounded-2xl border p-6"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("ui.close_tour")}
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring absolute top-4 right-4 rounded-full p-1.5 transition-colors outline-none focus-visible:ring-2"
        >
          <X className="size-4" aria-hidden />
        </button>

        <div className="flex gap-1.5 pr-8" aria-hidden>
          {STEPS.map((s, i) => (
            <span
              key={s.id}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                i <= step ? "bg-brand" : "bg-muted"
              )}
            />
          ))}
        </div>

        <div>
          <h3 id="product-tour-title" className="text-base font-semibold">
            {t(current.titleKey, { appName: appName || "the platform" })}
          </h3>
          <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
            {t(current.descKey)}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm transition-colors disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden /> {t("common.back")}
          </button>
          <span className="text-muted-foreground text-xs tabular-nums">
            {step + 1} / {STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => (isLast ? dismiss() : setStep((s) => s + 1))}
            className="text-brand flex items-center gap-1 text-sm font-medium hover:underline"
          >
            {isLast ? (
              <>
                <Check className="size-4" aria-hidden /> {t("ui.done")}
              </>
            ) : (
              <>
                {t("common.next")} <ChevronRight className="size-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
