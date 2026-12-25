"use client"

import { useState } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type PricingPlan = {
  id: number
  name: string
  description: string
  currency: string
  monthlyCents: number
  yearlyCents: number
  features: string[]
  featured: boolean
  trialDays: number
}

function formatPrice(cents: number, currency: string, locale: string, free: string) {
  if (cents === 0) return free
  const amount = cents / 100
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(amount % 1 === 0 ? 0 : 2)}`
  }
}

export function PricingPlans({ plans }: { plans: PricingPlan[] }) {
  const { t, i18n } = useTranslation()
  const [yearly, setYearly] = useState(false)

  if (plans.length === 0) {
    return (
      <p className="text-muted-foreground py-16 text-center">{t("pricing.plans_coming_soon")}</p>
    )
  }

  return (
    <div>
      {/* Billing toggle */}
      <div className="mb-12 flex justify-center">
        <div className="bg-muted inline-flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => setYearly(false)}
            className={cn(
              "rounded-full px-5 py-1.5 text-sm font-medium transition-colors",
              !yearly ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
            )}
          >
            {t("pricing.monthly")}
          </button>
          <button
            type="button"
            onClick={() => setYearly(true)}
            className={cn(
              "flex items-center gap-2 rounded-full px-5 py-1.5 text-sm font-medium transition-colors",
              yearly ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
            )}
          >
            {t("pricing.yearly")}
            <span className="bg-primary text-primary-foreground rounded-full px-1.5 py-0.5 text-[10px] font-bold">
              {t("pricing.save_20")}
            </span>
          </button>
        </div>
      </div>

      <div
        className={cn(
          "mx-auto grid gap-6",
          plans.length <= 2
            ? "max-w-2xl sm:grid-cols-2"
            : "max-w-6xl sm:grid-cols-2 lg:grid-cols-3"
        )}
      >
        {plans.map((plan) => {
          const cents = yearly ? plan.yearlyCents : plan.monthlyCents
          const free = cents === 0
          return (
            <div
              key={plan.id}
              className={cn(
                "bg-card relative flex flex-col rounded-3xl border p-7 shadow-sm",
                plan.featured && "border-brand-gradient border-2 ring-primary/20 ring-2"
              )}
            >
              {plan.featured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-primary text-primary-foreground rounded-full px-3 py-1 text-xs font-semibold shadow">
                    {t("pricing.most_popular")}
                  </span>
                </div>
              )}
              <h3 className="text-lg font-bold">{plan.name}</h3>
              {plan.description && (
                <p className="text-muted-foreground mt-1 text-sm">{plan.description}</p>
              )}
              <div className="mt-5 mb-6">
                <span className="text-4xl font-bold">
                  {formatPrice(cents, plan.currency, i18n.language, t("pricing.free"))}
                </span>
                {!free && (
                  <span className="text-muted-foreground ml-1 text-sm">
                    {yearly ? `/${t("pricing.per_year")}` : `/${t("pricing.per_month")}`}
                  </span>
                )}
                {plan.trialDays > 0 && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {t("pricing.includes_trial", { days: plan.trialDays })}
                  </p>
                )}
              </div>
              {plan.features.length > 0 && (
                <ul className="mb-7 flex-1 space-y-2.5">
                  {plan.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm">
                      <Check className="text-brand mt-0.5 h-4 w-4 flex-shrink-0" />
                      <span className="text-muted-foreground">{feat}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                asChild
                className="mt-auto w-full rounded-full"
                variant={plan.featured ? "default" : "outline"}
              >
                <Link href="/register">
                  {free ? t("pricing.get_started_free") : t("pricing.get_started")}
                </Link>
              </Button>
            </div>
          )
        })}
      </div>

      <p className="text-muted-foreground mt-10 text-center text-sm">
        {t("pricing.money_back_no_card")}
      </p>
    </div>
  )
}
