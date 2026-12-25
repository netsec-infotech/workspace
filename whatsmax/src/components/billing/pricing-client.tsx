"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { Check, Zap } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import type { PricingPlan } from "@/modules/billing/service"
import type { GatewayDescriptor } from "@/modules/billing/types"

type Cycle = "month" | "year"

export function PricingClient({
  plans,
  gateways,
  displayCurrency,
  flash,
}: {
  plans: PricingPlan[]
  gateways: GatewayDescriptor[]
  /** Currency the prices are shown in (PricingController display currency). */
  displayCurrency?: string | null
  /** `?checkout=canceled` / iyzico `?error=` / `?checkout=success` banners (Pricing.jsx). */
  flash?: { error?: string | null; success?: string | null }
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [cycle, setCycle] = useState<Cycle>("month")
  const anyGatewayConfigured = gateways.some((g) => g.configured)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pricing.title")}
        description={t("pricing.transparent")}
      >
        <div className="bg-muted flex items-center gap-1 rounded-lg p-1">
          <button
            type="button"
            onClick={() => setCycle("month")}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition",
              cycle === "month"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t("pricing.monthly")}
          </button>
          <button
            type="button"
            onClick={() => setCycle("year")}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition",
              cycle === "year"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t("pricing.yearly")}{" "}
            <span className="text-emerald-700 dark:text-emerald-400">{t("pricing.save_15")}</span>
          </button>
        </div>
      </PageHeader>

      <PageOverview feature="pricing" />

      {flash?.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300"
        >
          {flash.error}
        </div>
      )}
      {flash?.success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300"
        >
          {flash.success}
        </div>
      )}

      {!anyGatewayConfigured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-300">
          {t("pricing.no_gateway_notice")}
        </div>
      )}

      {plans.length === 0 ? (
        <EmptyState
          icon={Zap}
          title={t("pricing.no_plans")}
          description={t("pricing.no_plans_desc")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const priceDisplay =
              cycle === "year" ? plan.yearly_price_display : plan.monthly_price_display
            return (
              <Card
                key={plan.id}
                className={cn(
                  "relative flex flex-col",
                  plan.popular && "border-brand-gradient border-2 ring-primary/30 ring-2"
                )}
              >
                {plan.popular && (
                  <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 gap-1">
                    <Zap className="h-3 w-3" /> {t("pricing.most_popular")}
                  </Badge>
                )}
                <CardContent className="flex flex-1 flex-col p-6">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold">{plan.name}</h3>
                    {plan.description && (
                      <p className="text-muted-foreground mt-1 text-sm">{plan.description}</p>
                    )}
                    <div className="mt-4">
                      <span className="text-3xl font-bold">
                        {plan.is_free ? t("pricing.free") : (priceDisplay ?? "—")}
                      </span>
                      {!plan.is_free && (
                        <span className="text-muted-foreground ml-1 text-sm">
                          / {cycle === "year" ? t("pricing.per_year") : t("pricing.per_month")}
                        </span>
                      )}
                    </div>
                    {!plan.is_free && displayCurrency && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        {t("pricing.shown_in", { currency: displayCurrency })}
                      </p>
                    )}
                    {plan.trial_days > 0 && (
                      <p className="text-brand mt-1 text-xs">
                        {t("pricing.trial_days", { days: plan.trial_days })}
                      </p>
                    )}
                    <ul className="text-muted-foreground mt-5 space-y-2 text-sm">
                      {plan.features.map((f, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <Check className="text-brand h-4 w-4 shrink-0" />
                          {f}
                        </li>
                      ))}
                      {plan.white_label_enabled && (
                        <li className="flex items-center gap-2">
                          <Check className="text-brand h-4 w-4 shrink-0" /> {t("pricing.white_label")}
                        </li>
                      )}
                    </ul>
                  </div>
                  <div className="mt-6">
                    {plan.is_free ? (
                      <p className="text-muted-foreground text-center text-sm">
                        {t("pricing.free_no_payment")}
                      </p>
                    ) : (
                      <Button
                        className="w-full"
                        variant={plan.popular ? "default" : "outline"}
                        disabled={!anyGatewayConfigured}
                        onClick={() =>
                          router.push(`/app/checkout?plan=${plan.slug}&cycle=${cycle}`)
                        }
                      >
                        {t("pricing.get_started")}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
