"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { toast } from "sonner"
import { Plus, MoreHorizontal, Pencil, Trash2, Tag, Check, X } from "lucide-react"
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
import { CouponFormDialog, type CouponLike } from "./coupon-form-dialog"
import { fmtDate } from "./format"

export interface CouponRow extends CouponLike {
  id: number
  times_redeemed: number
}

export function CouponsClient({
  coupons,
  plans = [],
  total,
  page = 1,
  lastPage = 1,
}: {
  coupons: CouponRow[]
  plans?: { id: number; name: string }[]
  total?: number
  page?: number
  lastPage?: number
}) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CouponRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CouponRow | null>(null)

  async function deleteCoupon(coupon: CouponRow) {
    const res = await fetch(`/api/admin/coupons/${coupon.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Coupon deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete coupon.")
    }
    setDeleteTarget(null)
  }

  function amountLabel(c: CouponRow) {
    return c.kind === "percent" ? `${c.amount}%` : `${(c.amount / 100).toFixed(2)} off`
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" description={`${total ?? coupons.length} coupon${(total ?? coupons.length) === 1 ? "" : "s"}.`}>
        <Button
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> New coupon
        </Button>
      </PageHeader>

      <PageOverview feature="admin-coupons" />

      {coupons.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No coupons yet"
          description="Create a discount coupon for checkout."
          action={
            <Button
              onClick={() => {
                setEditing(null)
                setDialogOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> New coupon
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead className="hidden md:table-cell">Duration</TableHead>
                <TableHead className="hidden lg:table-cell">Redemptions</TableHead>
                <TableHead className="hidden lg:table-cell">Expires</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {coupons.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono font-medium">{c.code}</TableCell>
                  <TableCell>{amountLabel(c)}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {c.duration === "repeating"
                      ? `Repeating (${c.duration_in_months ?? "?"} mo)`
                      : c.duration === "forever"
                        ? "Forever"
                        : "Once"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {c.times_redeemed}
                    {c.max_redemptions != null ? ` / ${c.max_redemptions}` : ""}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {fmtDate(c.expires_at)}
                  </TableCell>
                  <TableCell>
                    {c.enabled ? (
                      <Badge variant="secondary" className="gap-1">
                        <Check className="h-3 w-3" /> Active
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <X className="h-3 w-3" /> Disabled
                      </Badge>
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
                          onClick={() => {
                            setEditing(c)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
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
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Page {page} of {lastPage}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild disabled={page <= 1}>
              <Link href={page > 2 ? `/admin/coupons?page=${page - 1}` : "/admin/coupons"} aria-disabled={page <= 1}>Previous</Link>
            </Button>
            <Button variant="outline" size="sm" asChild disabled={page >= lastPage}>
              <Link href={`/admin/coupons?page=${page + 1}`} aria-disabled={page >= lastPage}>Next</Link>
            </Button>
          </div>
        </div>
      )}

      <CouponFormDialog open={dialogOpen} onOpenChange={setDialogOpen} coupon={editing} plans={plans} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete coupon?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteTarget?.code}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && deleteCoupon(deleteTarget)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
