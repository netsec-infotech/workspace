"use client"

import Link from "next/link"
import { useTranslation } from "react-i18next"
import type { OnboardingSummary } from "@/components/onboarding/steps"

/**
 * Topbar onboarding progress pill — port of Components/Topbar.jsx:126-140.
 * Hidden once every step is complete.
 */
export function OnboardingPill({ summary }: { summary: OnboardingSummary | null | undefined }) {
  const { t } = useTranslation()
  if (!summary || summary.is_complete) return null
  return (
    <Link
      href="/app/onboarding"
      title={t("ui.getting_started")}
      className="bg-muted/50 hover:bg-muted hidden max-w-[200px] min-w-[150px] shrink-0 flex-col justify-center gap-1 rounded-md border px-3 py-1.5 transition-colors md:flex"
    >
      <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium">
        <span className="truncate tabular-nums">
          {t("ui.onboarding_progress", { done: summary.done, total: summary.total })}
        </span>
        <span className="text-primary shrink-0 tabular-nums">{summary.percent}%</span>
      </div>
      <div className="bg-muted-foreground/20 h-1.5 overflow-hidden rounded-full">
        <div
          className="bg-primary h-full rounded-full transition-all duration-500"
          style={{ width: `${summary.percent}%` }}
        />
      </div>
    </Link>
  )
}
