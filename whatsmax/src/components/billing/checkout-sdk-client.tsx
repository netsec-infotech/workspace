"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AlertCircle, Loader2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

/**
 * Port of resources/js/Pages/client/Checkout/Sdk.jsx: load the provider SDK,
 * start the authorization flow from the session id, and let the gateway redirect
 * back to the return URL configured server-side (the billing page).
 */

export interface SdkCheckout {
  provider: string
  session_id: string
  mode: "sandbox" | "production"
}

const SDK_SRC: Record<string, string> = {
  cashfree: "https://sdk.cashfree.com/js/v3/cashfree.js",
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === "true") return resolve()
      existing.addEventListener("load", () => resolve())
      existing.addEventListener("error", () => reject(new Error("Failed to load payment SDK.")))
      return
    }
    const script = document.createElement("script")
    script.src = src
    script.async = true
    script.onload = () => {
      script.dataset.loaded = "true"
      resolve()
    }
    script.onerror = () => reject(new Error("Failed to load payment SDK."))
    document.body.appendChild(script)
  })
}

type CashfreeInstance = {
  subscriptionsCheckout?: (o: Record<string, unknown>) => Promise<{ error?: { message?: string } } | void>
  checkout?: (o: Record<string, unknown>) => Promise<{ error?: { message?: string } } | void>
}

async function launchCashfree({ session_id, mode }: SdkCheckout) {
  const factory = (window as unknown as { Cashfree?: (o: { mode: string }) => CashfreeInstance })
    .Cashfree
  if (typeof factory !== "function") throw new Error("Cashfree SDK unavailable.")
  const cashfree = factory({ mode: mode === "production" ? "production" : "sandbox" })
  const options = { subscriptionSessionId: session_id, redirectTarget: "_self" }

  // Prefer the subscriptions flow; fall back to the generic checkout method across SDK builds.
  if (typeof cashfree.subscriptionsCheckout === "function") {
    return cashfree.subscriptionsCheckout(options)
  }
  if (typeof cashfree.checkout === "function") {
    return cashfree.checkout({ paymentSessionId: session_id, redirectTarget: "_self" })
  }
  throw new Error("Cashfree checkout method not found.")
}

export function CheckoutSdkClient({
  checkout,
  planName,
}: {
  checkout: SdkCheckout
  planName: string
}) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const fallback = t("pricing.checkout_unavailable")
    const run = async () => {
      const src = SDK_SRC[checkout.provider]
      try {
        if (!src || !checkout.session_id) throw new Error(fallback)
        await loadScript(src)
        if (checkout.provider === "cashfree") {
          const result = await launchCashfree(checkout)
          if (result && result.error) throw new Error(result.error.message || fallback)
        }
      } catch (e) {
        setError((e as Error).message || fallback)
      }
    }
    void run()
  }, [checkout, t])

  return (
    <div className="mx-auto max-w-md py-16">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          {error ? (
            <>
              <AlertCircle className="h-10 w-10 text-red-500" />
              <h2 className="text-lg font-semibold">{t("pricing.checkout_failed")}</h2>
              <p className="text-muted-foreground text-sm">{error}</p>
              <Button asChild size="sm">
                <Link href="/app/pricing">{t("common.back")}</Link>
              </Button>
            </>
          ) : (
            <>
              <Loader2 className="text-brand h-10 w-10 animate-spin" />
              <h2 className="text-lg font-semibold">{t("pricing.redirecting")}</h2>
              <p className="text-muted-foreground text-sm">
                {planName
                  ? t("pricing.completing_subscription", { name: planName })
                  : t("pricing.do_not_close_window")}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
