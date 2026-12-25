"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2, RefreshCw, PackageCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Order detail actions: pull the latest state from the platform, or mark the
 * order fulfilled with optional tracking. Wires the /refresh and /fulfill
 * endpoints; the server re-renders on router.refresh().
 */
export function OrderActions({
  orderId,
  isFulfilled,
  trackingNumber: initialTrackingNumber = null,
  trackingUrl: initialTrackingUrl = null,
}: {
  orderId: number
  isFulfilled: boolean
  /** Existing tracking, used to prefill the fulfill dialog (Orders/Show.jsx useForm defaults). */
  trackingNumber?: string | null
  trackingUrl?: string | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)
  const [fulfillOpen, setFulfillOpen] = useState(false)
  const [fulfilling, setFulfilling] = useState(false)
  const [trackingNumber, setTrackingNumber] = useState(initialTrackingNumber ?? "")
  const [trackingUrl, setTrackingUrl] = useState(initialTrackingUrl ?? "")

  async function refresh() {
    setRefreshing(true)
    try {
      const res = await fetch(`/api/app/ecommerce/orders/${orderId}/refresh`, {
        method: "POST",
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success(body?.message || t("ecommerce.order_refreshed"))
        router.refresh()
      } else {
        toast.error(body?.message || t("ecommerce.refresh_failed"))
      }
    } catch {
      toast.error(t("ecommerce.refresh_failed"))
    } finally {
      setRefreshing(false)
    }
  }

  async function fulfill() {
    setFulfilling(true)
    try {
      const res = await fetch(`/api/app/ecommerce/orders/${orderId}/fulfill`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracking_number: trackingNumber.trim() || null,
          tracking_url: trackingUrl.trim() || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success(body?.message || t("ecommerce.order_fulfilled"))
        setFulfillOpen(false)
        setTrackingNumber("")
        setTrackingUrl("")
        router.refresh()
      } else {
        toast.error(body?.message || t("ecommerce.fulfill_failed"))
      }
    } catch {
      toast.error(t("ecommerce.fulfill_failed"))
    } finally {
      setFulfilling(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {t("ecommerce.refresh")}
        </Button>
        {!isFulfilled && (
          <Button size="sm" onClick={() => setFulfillOpen(true)}>
            <PackageCheck className="mr-1.5 h-3.5 w-3.5" />
            {t("ecommerce.mark_fulfilled")}
          </Button>
        )}
      </div>

      <Dialog open={fulfillOpen} onOpenChange={(v) => !fulfilling && setFulfillOpen(v)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ecommerce.fulfill_order")}</DialogTitle>
            <DialogDescription>{t("ecommerce.fulfill_hint")}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              fulfill()
            }}
            className="space-y-3"
          >
            <div className="space-y-2">
              <Label htmlFor="tracking_number">{t("ecommerce.tracking_number")}</Label>
              <Input
                id="tracking_number"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="1Z999AA10123456784"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tracking_url">{t("ecommerce.tracking_url")}</Label>
              <Input
                id="tracking_url"
                type="url"
                value={trackingUrl}
                onChange={(e) => setTrackingUrl(e.target.value)}
                placeholder="https://track.example.com/1Z999AA10123456784"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFulfillOpen(false)}
                disabled={fulfilling}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={fulfilling}>
                {fulfilling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {fulfilling ? t("ecommerce.fulfilling") : t("ecommerce.confirm_fulfill")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
