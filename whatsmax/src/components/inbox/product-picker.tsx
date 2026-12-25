"use client"

import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, Search, Send, ShoppingBag, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { EmptyState } from "@/components/empty-state"
import type { InboxMessage } from "./message-bubble"

/**
 * Share-a-product popover for the Inbox composer. Searches connected-store
 * products (GET /api/app/ecommerce/products/search) and shares the picked
 * product into the conversation as a message via the reply endpoint.
 *
 * Mount inside the composer as an absolute popover, e.g. toggled from a
 * toolbar button in `composer.tsx`:
 *   {showProducts && (
 *     <ProductPicker
 *       conversationUuid={conversationUuid}
 *       onSent={(msg, err) => { onSent(msg); if (err) onError(err); setShowProducts(false) }}
 *       onClose={() => setShowProducts(false)}
 *     />
 *   )}
 */

interface ProductResult {
  id: number
  name: string | null
  sku: string | null
  price: string
  currency: string | null
  inventory_quantity: number | null
  status: string | null
  image_url: string | null
  platform: string
}

export function ProductPicker({
  conversationUuid,
  onSent,
  onClose,
}: {
  conversationUuid: string
  onSent: (message: InboxMessage | undefined, error?: string | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [debounced, setDebounced] = useState("")
  const [sendingId, setSendingId] = useState<number | null>(null)
  const [error, setError] = useState("")

  // Close on outside click.
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener("mousedown", handle)
    return () => document.removeEventListener("mousedown", handle)
  }, [onClose])

  // Debounce so each keystroke doesn't fire a request.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 250)
    return () => clearTimeout(t)
  }, [query])

  const { data, isLoading } = useQuery({
    queryKey: ["ecommerce-product-search", debounced],
    queryFn: async () => {
      const res = await fetch(
        `/api/app/ecommerce/products/search?q=${encodeURIComponent(debounced)}`
      )
      if (!res.ok) throw new Error("Failed to search products")
      return (await res.json()) as ProductResult[]
    },
  })

  const products = data ?? []

  async function share(p: ProductResult) {
    if (sendingId !== null) return
    setSendingId(p.id)
    setError("")
    try {
      // The server builds the card: it has the store currency and the raw
      // platform payload needed for a real storefront link, and it sends the
      // photo as an image rather than pasting the URL into the body.
      const res = await fetch(`/api/app/inbox/${conversationUuid}/share-product`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_id: p.id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.error || body?.message || t("inbox.failed_share_product"))
      onSent(body?.message, body?.error ?? null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSendingId(null)
    }
  }

  return (
    <div
      ref={ref}
      className="absolute bottom-full left-0 right-0 mb-2 z-20 flex max-h-80 flex-col rounded-xl border border-border bg-card shadow-xl"
    >
      <div className="flex items-center gap-2 border-b border-border p-2">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("inbox.search_products_share")}
          className="flex-1 bg-transparent text-sm text-foreground focus:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {error && <p className="px-3 py-2 text-xs text-red-700 dark:text-red-400">{error}</p>}

      <div className="overflow-y-auto">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("inbox.loading_products")}</p>
        ) : products.length === 0 ? (
          <div className="py-6">
            <EmptyState
              icon={ShoppingBag}
              title={t("inbox.no_products")}
              description={t("inbox.no_products_match")}
            />
          </div>
        ) : (
          products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => share(p)}
              disabled={sendingId !== null}
              className="flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left transition last:border-0 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-60"
            >
              {p.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image_url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {p.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.sku ? `${p.sku} · ` : ""}
                  {p.currency ? `${p.currency} ` : ""}
                  {p.price}
                  {p.inventory_quantity != null && (
                    <span className="text-muted-foreground"> · {t("inbox.in_stock", { count: p.inventory_quantity })}</span>
                  )}
                </p>
              </div>
              {sendingId === p.id ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Send className="h-4 w-4 shrink-0 text-muted-foreground/60" />
              )}
            </button>
          ))
        )}
      </div>
    </div>
  )
}
