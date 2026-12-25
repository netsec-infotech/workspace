"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import {
  Search,
  Package,
  AlertTriangle,
  XOctagon,
  type LucideIcon,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

export interface ProductRow {
  id: number
  name: string
  sku: string | null
  price: string
  inventory_quantity: number | null
  status: string | null
  image_url: string | null
  platform: string
}
export interface StoreOption {
  id: number
  name: string | null
}
interface Stats {
  total: number
  low_stock: number
  out_of_stock: number
}

const ALL_STORES = "__all__"

function StatCard({
  label,
  value,
  Icon,
  tone = "default",
}: {
  label: string
  value: string | number
  Icon: LucideIcon
  tone?: "default" | "amber" | "red"
}) {
  const tones = {
    default: "text-foreground",
    amber: "text-amber-700 dark:text-amber-400",
    red: "text-red-700 dark:text-red-400",
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <Icon className={`h-5 w-5 ${tones[tone]}`} />
        <div>
          <p className="text-muted-foreground text-xs">{label}</p>
          <p className={`text-xl font-semibold ${tones[tone]}`}>{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function StockBadge({ qty, threshold }: { qty: number | null; threshold: number }) {
  const { t } = useTranslation()
  if (qty === null || qty === undefined)
    return <span className="text-muted-foreground text-xs">—</span>
  if (qty <= 0)
    return (
      <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
        {t("ecommerce.out_of_stock")}
      </Badge>
    )
  if (qty <= threshold)
    return (
      <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
        {t("ecommerce.stock_n_low", { count: qty })}
      </Badge>
    )
  return <span className="text-sm">{qty}</span>
}

export function ProductsClient({
  products,
  page,
  lastPage,
  stores,
  stats,
  lowStockThreshold,
  filters,
}: {
  products: ProductRow[]
  total: number
  page: number
  perPage: number
  lastPage: number
  stores: StoreOption[]
  stats: Stats
  lowStockThreshold: number
  filters: { store_id?: string; search?: string; low_stock?: boolean }
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [search, setSearch] = useState(filters.search ?? "")

  const pushParams = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString())
      mutate(next)
      startTransition(() => router.push(`${pathname}?${next.toString()}`))
    },
    [params, pathname, router]
  )

  function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    pushParams((p) => {
      if (search) p.set("search", search)
      else p.delete("search")
      p.delete("page")
    })
  }

  function changeStore(value: string) {
    pushParams((p) => {
      if (value && value !== ALL_STORES) p.set("store_id", value)
      else p.delete("store_id")
      p.delete("page")
    })
  }

  function toggleLowStock(checked: boolean) {
    pushParams((p) => {
      if (checked) p.set("low_stock", "1")
      else p.delete("low_stock")
      p.delete("page")
    })
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ecommerce.products")}
        description={t("ecommerce.products_sub")}
      />

      <PageOverview feature="products" />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("ecommerce.total_products")} value={stats.total} Icon={Package} />
        <StatCard label={t("ecommerce.low_stock")} value={stats.low_stock} Icon={AlertTriangle} tone="amber" />
        <StatCard label={t("ecommerce.out_of_stock")} value={stats.out_of_stock} Icon={XOctagon} tone="red" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <form onSubmit={submitSearch} className="relative flex-1">
          <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("ecommerce.search_products")}
            className="pl-9"
          />
        </form>
        <Select value={filters.store_id ?? ALL_STORES} onValueChange={changeStore}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder={t("ecommerce.all_stores")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_STORES}>{t("ecommerce.all_stores")}</SelectItem>
            {stores.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>
                {s.name ?? t("ecommerce.store_number", { id: s.id })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Label className="flex items-center gap-2 px-2 text-sm">
          <Checkbox
            checked={!!filters.low_stock}
            onCheckedChange={(v) => toggleLowStock(v === true)}
          />
          {t("ecommerce.low_stock_only")}
        </Label>
      </div>

      <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ecommerce.product")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("ecommerce.sku")}</TableHead>
              <TableHead className="text-right">{t("ecommerce.price")}</TableHead>
              <TableHead className="text-right">{t("ecommerce.stock")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground py-8 text-center">
                  {t("ecommerce.no_products")}
                </TableCell>
              </TableRow>
            ) : (
              products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {p.image_url ? (
                        // The shop's own CDN serves these; routing them through the image
                        // optimizer would mean allow-listing every connected shop's hostname.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.image_url}
                          alt=""
                          width={36}
                          height={36}
                          className="bg-muted h-9 w-9 rounded-lg object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="bg-muted flex h-9 w-9 items-center justify-center rounded-lg">
                          <Package className="text-muted-foreground h-4 w-4" />
                        </div>
                      )}
                      <span className="font-medium">{p.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden sm:table-cell">
                    {p.sku || "—"}
                  </TableCell>
                  <TableCell className="text-right">{p.price}</TableCell>
                  <TableCell className="text-right">
                    <StockBadge qty={p.inventory_quantity} threshold={lowStockThreshold} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {lastPage > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            {t("pagination.page_of", { current: page, last: lastPage })}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
              {t("pagination.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= lastPage}
              onClick={() => goToPage(page + 1)}
            >
              {t("pagination.next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
