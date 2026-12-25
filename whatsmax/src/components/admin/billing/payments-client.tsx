"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Receipt, MoreHorizontal, Undo2, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { fmtMoney, fmtDate } from "./format"

export interface PaymentRow {
  id: number
  user: { id: number; name: string; email: string } | null
  gateway: string
  amount_cents: number
  currency_code: string | null
  status: string
  invoice_path: string | null
  refunded_at: string | null
  refunded_cents: number | null
  plan: { name: string } | null
  created_at: string
}

const ALL = "__all__"
const STATUSES = ["succeeded", "pending", "failed", "refunded"]

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  succeeded: "default",
  pending: "secondary",
  failed: "destructive",
  refunded: "outline",
}

export function PaymentsClient({
  payments,
  total,
  page,
  lastPage,
  filters,
}: {
  payments: PaymentRow[]
  total: number
  page: number
  lastPage: number
  filters: { status?: string; gateway?: string }
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [refundTarget, setRefundTarget] = useState<PaymentRow | null>(null)

  const pushParams = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString())
      mutate(next)
      startTransition(() => router.push(`${pathname}?${next.toString()}`))
    },
    [params, pathname, router]
  )

  function changeStatus(value: string) {
    pushParams((p) => {
      if (value && value !== ALL) p.set("status", value)
      else p.delete("status")
      p.delete("page")
    })
  }

  function changeGateway(value: string) {
    pushParams((p) => {
      if (value) p.set("gateway", value)
      else p.delete("gateway")
      p.delete("page")
    })
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
  }

  async function refund(p: PaymentRow) {
    const res = await fetch(`/api/admin/payments/${p.id}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
    if (res.ok) {
      toast.success("Refund processed.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not process refund.")
    }
    setRefundTarget(null)
  }

  // unique gateways for the filter dropdown
  const gateways = Array.from(new Set(payments.map((p) => p.gateway))).sort()

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description={`${total} transaction${total === 1 ? "" : "s"}.`} />

      <PageOverview feature="admin-payments" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Select value={filters.status ?? ALL} onValueChange={changeStatus}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.gateway ?? ALL} onValueChange={(v) => changeGateway(v === ALL ? "" : v)}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="All gateways" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All gateways</SelectItem>
            {gateways.map((g) => (
              <SelectItem key={g} value={g}>
                {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {payments.length === 0 ? (
        <EmptyState icon={Receipt} title="No payments" description="No transactions match this filter." />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Gateway</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Date</TableHead>
                <TableHead className="hidden md:table-cell">Invoice</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.user?.name ?? "—"}</div>
                    <div className="text-muted-foreground text-xs">{p.user?.email ?? ""}</div>
                  </TableCell>
                  <TableCell>{p.gateway}</TableCell>
                  <TableCell>
                    {fmtMoney(p.amount_cents, p.currency_code)}
                    {p.refunded_cents ? (
                      <span className="text-muted-foreground block text-xs">
                        refunded {fmtMoney(p.refunded_cents, p.currency_code)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[p.status] ?? "secondary"}>{p.status}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {fmtDate(p.created_at)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.invoice_path ? (
                      <a
                        href={p.invoice_path}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand inline-flex items-center gap-1 hover:underline"
                      >
                        <FileText className="h-4 w-4" /> View
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="text-destructive"
                          disabled={!!p.refunded_at || p.status === "refunded"}
                          onClick={() => setRefundTarget(p)}
                        >
                          <Undo2 className="mr-2 h-4 w-4" /> Refund
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            Page {page} of {lastPage}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => goToPage(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={!!refundTarget} onOpenChange={(v) => !v && setRefundTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refund payment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark the {refundTarget ? fmtMoney(refundTarget.amount_cents, refundTarget.currency_code) : ""}{" "}
              transaction as refunded.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => refundTarget && refund(refundTarget)}>
              Mark refunded
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
