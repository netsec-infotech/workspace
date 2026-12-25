"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, MoreHorizontal, Pencil, Trash2, Package, Check, X, Copy, ArrowUp, ArrowDown } from "lucide-react"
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
  DropdownMenuSeparator,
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
import { PlanFormDialog, type PlanLike } from "./plan-form-dialog"
import { fmtMoney } from "./format"

export interface PlanRow extends PlanLike {
  id: number
}

export function PlansClient({
  plans,
  currencies = [],
  defaultCurrency = "USD",
  initialEditId,
}: {
  plans: PlanRow[]
  /** `?id=` from the admin global search — opens that plan's edit dialog. */
  initialEditId?: number
  currencies?: { code: string; symbol: string }[]
  defaultCurrency?: string
}) {
  const router = useRouter()
  const initial = initialEditId ? (plans.find((p) => p.id === initialEditId) ?? null) : null
  const [dialogOpen, setDialogOpen] = useState(Boolean(initial))
  const [editing, setEditing] = useState<PlanRow | null>(initial)
  const [deleteTarget, setDeleteTarget] = useState<PlanRow | null>(null)

  async function duplicatePlan(plan: PlanRow) {
    const res = await fetch(`/api/admin/plans/${plan.id}/duplicate`, { method: "POST" })
    if (res.ok) {
      toast.success("Plan duplicated.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not duplicate plan.")
    }
  }

  async function movePlan(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= plans.length) return
    const order = plans.map((p) => p.id)
    ;[order[index], order[target]] = [order[target], order[index]]
    const res = await fetch("/api/admin/plans/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order }),
    })
    if (res.ok) {
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not reorder plans.")
    }
  }

  async function deletePlan(plan: PlanRow) {
    const res = await fetch(`/api/admin/plans/${plan.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Plan deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete plan.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Plans" description={`${plans.length} plan${plans.length === 1 ? "" : "s"} configured.`}>
        <Button
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> New plan
        </Button>
      </PageHeader>

      <PageOverview feature="admin-plans" />

      {plans.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No plans yet"
          description="Create your first subscription plan."
          action={
            <Button
              onClick={() => {
                setEditing(null)
                setDialogOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> New plan
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Monthly</TableHead>
                <TableHead className="hidden md:table-cell">Yearly</TableHead>
                <TableHead className="hidden lg:table-cell">Trial</TableHead>
                <TableHead className="hidden lg:table-cell">Flags</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((p, i) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-muted-foreground font-mono text-xs">{p.slug}</div>
                  </TableCell>
                  <TableCell>{fmtMoney(p.monthly_price_cents, p.currency_code)}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.yearly_price_cents != null ? fmtMoney(p.yearly_price_cents, p.currency_code) : "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {p.trial_days > 0 ? `${p.trial_days} days` : "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {p.featured && <Badge variant="secondary">Featured</Badge>}
                      {p.popular && <Badge variant="secondary">Popular</Badge>}
                      {p.white_label_enabled && <Badge variant="secondary">White-label</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    {p.enabled ? (
                      <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <X className="text-muted-foreground h-4 w-4" />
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
                            setEditing(p)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => duplicatePlan(p)}>
                          <Copy className="mr-2 h-4 w-4" /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === 0} onClick={() => movePlan(i, -1)}>
                          <ArrowUp className="mr-2 h-4 w-4" /> Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={i === plans.length - 1}
                          onClick={() => movePlan(i, 1)}
                        >
                          <ArrowDown className="mr-2 h-4 w-4" /> Move down
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteTarget(p)}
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

      <PlanFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        plan={editing}
        currencies={currencies}
        defaultCurrency={defaultCurrency}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete plan?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteTarget?.name}. Subscriptions on this plan will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && deletePlan(deleteTarget)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
