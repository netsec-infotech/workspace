"use client"

import { useState, useTransition, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { CreditCard, MoreHorizontal, Ban, Plus, Download } from "lucide-react"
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
import { SubscriptionCreateDialog } from "./subscription-create-dialog"
import { fmtDate } from "./format"

export interface SubscriptionRow {
  id: number
  user: { id: number; name: string; email: string } | null
  plan: { id: number; name: string; slug: string } | null
  status: string
  gateway: string
  starts_at: string | null
  renews_at: string | null
  created_at: string
}

const ALL = "__all__"
const STATUSES = ["active", "trialing", "canceled", "past_due", "ended"]

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  active: "default",
  trialing: "secondary",
  canceled: "destructive",
  past_due: "destructive",
  ended: "outline",
}

export function SubscriptionsClient({
  subscriptions,
  plans,
  total,
  page,
  lastPage,
  filters,
}: {
  subscriptions: SubscriptionRow[]
  plans: { id: number; name: string }[]
  total: number
  page: number
  lastPage: number
  filters: { status?: string; gateway?: string }
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [cancelTarget, setCancelTarget] = useState<SubscriptionRow | null>(null)
  const [createOpen, setCreateOpen] = useState(false)

  const exportQuery = new URLSearchParams()
  if (filters.status) exportQuery.set("status", filters.status)
  if (filters.gateway) exportQuery.set("gateway", filters.gateway)
  const exportHref = `/api/admin/subscriptions/export${
    exportQuery.toString() ? `?${exportQuery.toString()}` : ""
  }`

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

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
  }

  async function cancelSubscription(sub: SubscriptionRow) {
    const res = await fetch(`/api/admin/subscriptions/${sub.id}/cancel`, { method: "POST" })
    if (res.ok) {
      toast.success("Subscription canceled.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not cancel subscription.")
    }
    setCancelTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Subscriptions" description={`${total} subscription${total === 1 ? "" : "s"}.`}>
        <Button variant="outline" asChild>
          <a href={exportHref}>
            <Download className="mr-2 h-4 w-4" /> Export
          </a>
        </Button>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New subscription
        </Button>
      </PageHeader>

      <PageOverview feature="admin-subscriptions" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Select value={filters.status ?? ALL} onValueChange={changeStatus}>
          <SelectTrigger className="w-full sm:w-48">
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
      </div>

      {subscriptions.length === 0 ? (
        <EmptyState icon={CreditCard} title="No subscriptions" description="No subscriptions match this filter." />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Gateway</TableHead>
                <TableHead className="hidden lg:table-cell">Renews</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscriptions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.user?.name ?? "—"}</div>
                    <div className="text-muted-foreground text-xs">{s.user?.email ?? ""}</div>
                  </TableCell>
                  <TableCell>{s.plan?.name ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[s.status] ?? "secondary"}>{s.status}</Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{s.gateway}</TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {fmtDate(s.renews_at)}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {fmtDate(s.created_at)}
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
                          disabled={s.status === "canceled" || s.status === "ended"}
                          onClick={() => setCancelTarget(s)}
                        >
                          <Ban className="mr-2 h-4 w-4" /> Cancel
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

      <SubscriptionCreateDialog
        plans={plans}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => router.refresh()}
      />

      <AlertDialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel subscription?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark {cancelTarget?.user?.name ?? "this user"}&apos;s subscription as canceled and
              end it immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep active</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancelTarget && cancelSubscription(cancelTarget)}>
              Cancel subscription
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
