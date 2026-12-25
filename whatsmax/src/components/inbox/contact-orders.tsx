"use client"

import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ShoppingBag } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Recent ecommerce orders for the current contact, rendered in the Inbox
 * right panel. Fetches GET /api/app/contacts/{uuid}/orders (max 5, newest
 * first). Mounted from `conversation-right-panel.tsx`.
 */

interface ContactOrder {
  number: string | null
  status: string | null
  financial_status: string | null
  fulfillment_status: string | null
  currency: string | null
  total: string
  tracking_url: string | null
  placed_at: string | null
}

const STATUS_COLORS: Record<string, string> = {
  fulfilled: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  paid: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  unfulfilled: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
}

export function ContactOrders({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const { data, isLoading, isError } = useQuery({
    queryKey: ["contact-orders", uuid],
    queryFn: async () => {
      const res = await fetch(`/api/app/contacts/${uuid}/orders`)
      if (!res.ok) throw new Error("Failed to load orders")
      return (await res.json()) as ContactOrder[]
    },
  })

  const orders = data ?? []

  if (isLoading) {
    return (
      <div className="p-4 border-b border-border">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.tab_orders")}</p>
        <p className="text-xs text-muted-foreground">{t("inbox.loading_orders")}</p>
      </div>
    )
  }

  // Nothing to show (no orders or error) — keep the panel compact.
  if (isError || orders.length === 0) return null

  return (
    <div className="p-4 border-b border-border">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
        {t("inbox.recent_orders")}
      </p>
      <div className="space-y-2">
        {orders.map((o, i) => {
          const label = o.fulfillment_status || o.financial_status || o.status
          return (
            <div
              key={o.number ?? i}
              className="rounded-lg border border-border px-2.5 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0 text-xs font-medium text-foreground">
                  <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{o.number ?? t("inbox.order")}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-foreground">
                  {o.currency ? `${o.currency} ` : ""}
                  {o.total}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                {label ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium capitalize",
                      STATUS_COLORS[label] ?? "bg-muted text-foreground"
                    )}
                  >
                    {label}
                  </span>
                ) : (
                  <span />
                )}
                {o.tracking_url && (
                  <a
                    href={o.tracking_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    {t("inbox.track_shipment")}
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
