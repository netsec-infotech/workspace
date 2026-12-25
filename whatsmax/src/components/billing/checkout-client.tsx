"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Check, CreditCard, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import type { CheckoutSummary } from "@/modules/billing/service"
import type { GatewayDescriptor } from "@/modules/billing/types"

export function CheckoutClient({
  summary,
  gateways,
  sessionId,
}: {
  summary: CheckoutSummary
  gateways: GatewayDescriptor[]
  /** Stripe session_id present on the success-return URL. */
  sessionId?: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const configured = gateways.filter((g) => g.configured)
  const [gateway, setGateway] = useState<string>(configured[0]?.key ?? "")
  const [paying, setPaying] = useState(false)
  // Start in the "fulfilling" state when we arrive with a session id so the
  // confirming spinner shows immediately (no setState inside the effect body).
  const fulfilling = Boolean(sessionId)

  // When returning from the gateway success URL, fulfil the checkout then route
  // to the billing page. Mirrors Client\BillingController::tryFulfil.
  useEffect(() => {
    if (!sessionId) return
    fetch("/api/app/checkout/fulfill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
    })
      .catch(() => {})
      .finally(() => {
        router.push("/app/billing?checkout=success")
      })
  }, [sessionId, router])

  const pay = async () => {
    if (!gateway) {
      toast.error(t("pricing.select_payment_method"))
      return
    }
    setPaying(true)
    try {
      const res = await fetch("/api/app/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: summary.plan.id,
          billing_cycle: summary.cycle,
          gateway,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.message ?? t("pricing.checkout_unavailable"))
        setPaying(false)
        return
      }
      if (json.url) {
        window.location.href = json.url
        return
      }
      // Gateways without a hosted redirect (Cashfree) hand back an SDK session;
      // the interstitial page launches the provider's JS SDK
      // (CheckoutController::store → client/Checkout/Sdk).
      if (json.checkout?.provider && json.checkout?.session_id) {
        const params = new URLSearchParams({
          provider: String(json.checkout.provider),
          session_id: String(json.checkout.session_id),
          mode: String(json.checkout.mode ?? "sandbox"),
          plan: summary.plan.name,
        })
        router.push(`/app/checkout/sdk?${params.toString()}`)
        return
      }
      toast.error(t("pricing.checkout_unavailable"))
      setPaying(false)
    } catch {
      toast.error(t("pricing.checkout_error"))
      setPaying(false)
    }
  }

  if (fulfilling) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <Loader2 className="text-brand h-8 w-8 animate-spin" />
        <p className="text-muted-foreground text-sm">{t("pricing.confirming_payment")}</p>
      </div>
    )
  }

  const fmt = (cents: number) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: summary.currency_code || "USD",
    }).format(cents / 100)

  return (
    <div className="space-y-6">
      <PageHeader title={t("pricing.checkout_title")} description={t("pricing.checkout_subtitle")} />

      <PageOverview feature="checkout" />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Order summary */}
        <Card className="lg:col-span-2">
          <CardContent className="space-y-5 p-6">
            <div>
              <h3 className="text-base font-semibold">{t("pricing.order_summary")}</h3>
              <p className="text-muted-foreground text-sm">
                {summary.plan.name} ·{" "}
                {summary.cycle === "year" ? t("pricing.billed_yearly") : t("pricing.billed_monthly")}
              </p>
            </div>

            {summary.plan.features.length > 0 && (
              <ul className="text-muted-foreground space-y-2 text-sm">
                {summary.plan.features.map((f, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Check className="text-brand h-4 w-4 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            )}

            {/* Gateway selection */}
            <div>
              <label className="mb-2 block text-sm font-medium">{t("pricing.payment_method")}</label>
              {configured.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t("pricing.no_gateway_contact_support")}
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {configured.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setGateway(g.key)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition",
                        gateway === g.key
                          ? "border-brand ring-primary/20 ring-2"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <CreditCard className="text-muted-foreground h-4 w-4" />
                      <span className="font-medium">{g.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Totals + pay */}
        <Card className="h-fit">
          <CardContent className="space-y-4 p-6">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t("pricing.subtotal")}</span>
              <span>{fmt(summary.price_cents)}</span>
            </div>
            <div className="flex justify-between border-t pt-3 font-semibold">
              <span>{t("pricing.total")}</span>
              <span>{fmt(summary.price_cents)}</span>
            </div>
            {summary.plan.trial_days > 0 && (
              <p className="text-muted-foreground text-xs">
                {t("pricing.includes_trial", { days: summary.plan.trial_days })}
              </p>
            )}
            <Button
              className="w-full"
              disabled={paying || configured.length === 0}
              onClick={pay}
            >
              {paying ? (
                <>
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" /> {t("pricing.redirecting")}
                </>
              ) : (
                t("pricing.pay")
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
