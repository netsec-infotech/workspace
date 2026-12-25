import Link from "next/link"
import { ArrowRight, ListChecks } from "lucide-react"
import { getT } from "@/lib/t"

/**
 * "Next step" banner — the onboarding nudge at the top of
 * Pages/client/Dashboard.jsx. Driven by OnboardingService-equivalent state
 * (recorded steps + auto-detected completions), so it disappears on its own
 * once every step is done.
 */
export async function OnboardingNudge({
  label,
  href,
  percent,
  done,
  total,
}: {
  label: string
  /** Where the step is completed; null for steps with no page (verify email). */
  href: string | null
  percent: number
  done: number
  total: number
}) {
  const { t } = await getT()
  return (
    <section
      aria-label={t("dashboard.onboarding_label")}
      className="bg-card shadow-soft flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3.5"
    >
      <span className="bg-brand/10 text-brand flex size-9 shrink-0 items-center justify-center rounded-full">
        <ListChecks className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate text-sm font-semibold">
          {t("client.next_step")} {label}
        </p>
        <div className="mt-1.5 flex items-center gap-2.5">
          <div
            className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t("dashboard.onboarding_progress")}
          >
            <div className="bg-brand h-full rounded-full" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
            {t("dashboard.steps_done", { done, total })}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {href && (
          <Link
            href={href}
            className="text-brand inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            {t("client.go")} <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
        <Link href="/app/onboarding" className="text-muted-foreground text-xs hover:underline">
          {t("client.view_all")}
        </Link>
      </div>
    </section>
  )
}
