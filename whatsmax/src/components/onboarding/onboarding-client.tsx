"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { CheckCircle2, Circle, ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import type { OnboardingStepState } from "./steps"

export type { OnboardingStepState }

export function OnboardingClient({
  steps,
  emailVerified = true,
}: {
  steps: OnboardingStepState[]
  emailVerified?: boolean
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const done = steps.filter((s) => s.completed).length
  const total = steps.length
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  const isComplete = done === total

  // Laravel only ever completes a step (Wizard.jsx markComplete).
  async function markComplete(step: OnboardingStepState) {
    if (step.completed) return
    const res = await fetch("/api/app/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: step.key }),
    })
    if (res.ok) {
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("onboarding.update_failed"))
    }
  }

  async function resendVerification() {
    const res = await fetch("/api/auth/resend-verification", { method: "POST" })
    const b = await res.json().catch(() => ({}))
    if (res.ok) toast.success(b?.message || t("profile.verification_link_sent"))
    else toast.error(b?.message || t("onboarding.verification_send_failed"))
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t("onboarding.title")}
        description={t("onboarding.subtitle")}
      />

      <PageOverview feature="onboarding" />

      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {t("ui.onboarding_progress", { done, total })}
            </span>
            <span className="text-muted-foreground tabular-nums">{percent}%</span>
          </div>
          <Progress value={percent} />
          {isComplete && (
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> {t("onboarding.complete_message")}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        {steps.map((step) => (
          <Card
            key={step.key}
            className={cn(
              step.completed && "border-emerald-500/30 bg-emerald-500/5"
            )}
          >
            <CardContent className="flex items-center gap-4 p-4">
              <button
                type="button"
                onClick={() => markComplete(step)}
                disabled={step.completed}
                className="shrink-0"
                title={step.completed ? t("onboarding.completed") : t("onboarding.mark_done")}
              >
                {step.completed ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Circle className="text-muted-foreground/50 h-6 w-6" />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "font-medium",
                    step.completed && "text-muted-foreground line-through"
                  )}
                >
                  {step.labelKey ? t(step.labelKey) : step.label}
                </p>
                <p className="text-muted-foreground text-sm">
                  {step.descriptionKey ? t(step.descriptionKey) : step.description}
                </p>
              </div>
              {!step.completed && step.key === "verify_email" && !emailVerified && (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={resendVerification}>
                  {t("onboarding.resend_email")}
                </Button>
              )}
              {!step.completed && step.href && (
                <Button variant="ghost" size="sm" asChild className="shrink-0">
                  <Link href={step.href}>
                    {t("client.go")} <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
