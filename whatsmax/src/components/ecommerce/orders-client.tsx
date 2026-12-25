"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import {
  Search,
  ShoppingBag,
  DollarSign,
  PackageCheck,
  Clock,
  type LucideIcon,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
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

export interface OrderRow {
  id: number
  number: string | null
  platform: string
  status: string | null
  financial_status: string | null
  fulfillment_status: string | null
  currency: string | null
  total: string
  placed_at: string | null
  contact: { uuid: string; name: string; email: string } | null
}
export interface StoreOption {
  id: number
  name: string | null
}
interface Stats {
  total: number
  revenue: number
  fulfilled: number
  unfulfilled: number
}

const ALL_STORES = "__all__"
const ALL_FULFILLMENT = "__all__"

function StatCard({
  label,
  value,
  Icon,
  tone = "default",
}: {
  label: string
  value: string | number
  Icon: LucideIcon
  tone?: "default" | "green" | "amber"
}) {
  const tones = {
    default: "text-foreground",
    green: "text-green-700 dark:text-green-400",
    amber: "text-amber-700 dark:text-amber-400",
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

function StatusBadge({
  value,
  fulfilled,
}: {
  value: string | null
  fulfilled?: boolean
}) {
  if (!value) return <span className="text-muted-foreground text-xs">—</span>
  if (fulfilled && value === "fulfilled") {
    return (
      <Badge className="bg-green-100 capitalize text-green-700 dark:bg-green-900/30 dark:text-green-300">
        {value}
      </Badge>
    )
  }
  return (
    <Badge variant="secondary" className="capitalize">
      {value}
    </Badge>
  )
}

export function OrdersClient({
  orders,
  page,
  lastPage,
  stores,
  stats,
  filters,
}: {
  orders: OrderRow[]
  total: number
  page: number
  perPage: number
  lastPage: number
  stores: StoreOption[]
  stats: Stats
  filters: { store_id?: string; fulfillment?: string; financial?: string; search?: string }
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

  function changeFulfillment(value: string) {
    pushParams((p) => {
      if (value && value !== ALL_FULFILLMENT) p.set("fulfillment", value)
      else p.delete("fulfillment")
      p.delete("page")
    })
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("ecommerce.orders")} description={t("ecommerce.orders_sub")} />

      <PageOverview feature="orders" />

      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label={t("ecommerce.total_orders")} value={stats.total} Icon={ShoppingBag} />
        <StatCard label={t("ecommerce.revenue")} value={stats.revenue} Icon={DollarSign} tone="green" />
        <StatCard label={t("ecommerce.fulfilled")} value={stats.fulfilled} Icon={PackageCheck} tone="green" />
        <StatCard label={t("ecommerce.unfulfilled")} value={stats.unfulfilled} Icon={Clock} tone="amber" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <form onSubmit={submitSearch} className="relative flex-1">
          <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("ecommerce.search_orders")}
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
        <Select value={filters.fulfillment ?? ALL_FULFILLMENT} onValueChange={changeFulfillment}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder={t("ecommerce.all_fulfillment")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FULFILLMENT}>{t("ecommerce.all_fulfillment")}</SelectItem>
            <SelectItem value="fulfilled">{t("ecommerce.fulfilled")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ecommerce.order")}</TableHead>
              <TableHead>{t("ecommerce.customer")}</TableHead>
              <TableHead className="text-right">{t("ecommerce.total")}</TableHead>
              <TableHead>{t("ecommerce.payment")}</TableHead>
              <TableHead>{t("ecommerce.fulfillment")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("ecommerce.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
                  {t("ecommerce.no_orders")}
                </TableCell>
              </TableRow>
            ) : (
              orders.map((o) => (
                <TableRow
                  key={o.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/app/ecommerce/orders/${o.id}`)}
                >
                  <TableCell className="font-medium">{o.number ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{o.contact?.name || "—"}</TableCell>
                  <TableCell className="text-right font-medium">
                    {o.currency} {o.total}
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={o.financial_status} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={o.fulfillment_status} fulfilled />
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden md:table-cell">
                    {o.placed_at ? new Date(o.placed_at).toLocaleDateString() : "—"}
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
