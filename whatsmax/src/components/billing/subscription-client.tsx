"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Package, RefreshCw, ArrowRight, CreditCard, FileText } from "lucide-react"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { TransactionRow } from "@/modules/billing/service"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"

export interface SubscriptionView {
  plan: { id: number; name: string; slug: string; trial_days: number }
  billing_cycle: string | null
  status: string
  renews_at: string | null
  ends_at: string | null
  trial_ends_at: string | null
  gateway: string | null
  managed_by_admin: boolean
}

export interface PlanOption {
  id: number
  name: string
}

const TX_STATUS_STYLE: Record<string, string> = {
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  refunded: "bg-red-500/15 text-red-700 dark:text-red-400",
}

function fmtMoney(cents: number, currency: string | null): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: (currency || "USD").toUpperCase(),
  }).format((cents || 0) / 100)
}

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  trialing: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  past_due: "bg-red-500/15 text-red-700 dark:text-red-400",
  canceled: "bg-muted text-muted-foreground",
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—"
  return format(new Date(iso), "PP")
}

function ChangePlanDialog({
  open,
  onOpenChange,
  subscription,
  plans,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  subscription: SubscriptionView
  plans: PlanOption[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [planId, setPlanId] = useState(String(subscription.plan.id))
  const [cycle, setCycle] = useState(subscription.billing_cycle ?? "month")
  const [saving, setSaving] = useState(false)
  const [couponCode, setCouponCode] = useState("")
  const [couponStatus, setCouponStatus] = useState<{
    valid: boolean
    message?: string
    kind?: string
    amount?: number
  } | null>(null)

  // Display-only validation (SubscriptionController::couponCheck) — Laravel never
  // sends the code with change-plan, so neither do we.
  const checkCoupon = async () => {
    if (!couponCode) return
    const res = await fetch("/api/app/billing/coupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: couponCode, plan_id: Number(planId) }),
    })
    setCouponStatus(await res.json().catch(() => ({ valid: false, message: t("subscription.coupon_check_failed") })))
  }

  const submit = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/app/billing/subscription", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: Number(planId), billing_cycle: cycle }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.message ?? t("subscription.change_plan_failed"))
        return
      }
      toast.success(json.message ?? t("subscription.plan_updated"))
      onOpenChange(false)
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("subscription.change_plan")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">{t("subscription.plan_label")}</label>
            <Select value={planId} onValueChange={setPlanId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">{t("subscription.billing_cycle")}</label>
            <div className="flex gap-2">
              {(["month", "year"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCycle(c)}
                  className={cn(
                    "flex-1 rounded-md border py-2 text-sm capitalize transition",
                    cycle === c ? "border-brand ring-primary/20 ring-2" : "hover:bg-muted/50"
                  )}
                >
                  {c === "month" ? t("subscription.cycle_monthly") : t("subscription.cycle_yearly")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="change-plan-coupon" className="mb-1 block text-sm font-medium">
              {t("subscription.coupon_code_label")}
            </label>
            <div className="flex gap-2">
              <Input
                id="change-plan-coupon"
                value={couponCode}
                onChange={(e) => {
                  setCouponCode(e.target.value.toUpperCase())
                  setCouponStatus(null)
                }}
                placeholder="SAVE20"
                className="font-mono"
              />
              <Button type="button" variant="outline" onClick={checkCoupon}>
                {t("subscription.apply")}
              </Button>
            </div>
            {couponStatus && (
              <p
                className={cn(
                  "mt-1 text-xs",
                  couponStatus.valid
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-red-700 dark:text-red-400"
                )}
              >
                {couponStatus.valid
                  ? t("subscription.coupon_applied", {
                      amount:
                        couponStatus.kind === "percent"
                          ? `${couponStatus.amount}%`
                          : `$${((couponStatus.amount ?? 0) / 100).toFixed(2)}`,
                    })
                  : couponStatus.message}
              </p>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            {t("subscription.proration_note")}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? t("common.saving") : t("subscription.confirm_change")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SubscriptionClient({
  subscription,
  canCancel,
  canUpgrade,
  plans,
  transactions = [],
}: {
  subscription: SubscriptionView | null
  canCancel: boolean
  canUpgrade: boolean
  plans: PlanOption[]
  /** Last 10 payments (SubscriptionController::show `transactions`). */
  transactions?: TransactionRow[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [showChange, setShowChange] = useState(false)
  const [canceling, setCanceling] = useState(false)

  const cancel = async () => {
    setCanceling(true)
    try {
      const res = await fetch("/api/app/billing/subscription", { method: "DELETE" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.message ?? t("subscription.cancel_failed"))
        return
      }
      toast.success(json.message ?? t("subscription.cancelled_success"))
      router.refresh()
    } finally {
      setCanceling(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("subscription.page_title")} description={t("client.subscription_subtitle")} />

      <PageOverview feature="subscription" />

      {subscription ? (
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="bg-brand-gradient-soft text-brand flex h-12 w-12 items-center justify-center rounded-lg">
                  <Package className="h-6 w-6" />
                </span>
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    {subscription.plan.name}
                    {subscription.billing_cycle && (
                      <span className="text-muted-foreground text-xs font-normal capitalize">
                        (
                        {subscription.billing_cycle === "year"
                          ? t("subscription.cycle_yearly")
                          : t("subscription.cycle_monthly")}
                        )
                      </span>
                    )}
                  </h2>
                  <Badge
                    variant="secondary"
                    className={cn("mt-1 capitalize", STATUS_STYLE[subscription.status])}
                  >
                    {subscription.status === "trialing"
                      ? t("subscription.free_trial")
                      : subscription.status === "active"
                        ? t("common.active")
                        : subscription.status}
                  </Badge>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {subscription.status === "trialing" && subscription.trial_ends_at
                      ? t("subscription.trial_ends", { date: fmtDate(subscription.trial_ends_at) })
                      : subscription.renews_at
                        ? t("subscription.renews_on", { date: fmtDate(subscription.renews_at) })
                        : subscription.ends_at
                          ? t("subscription.ends_on", { date: fmtDate(subscription.ends_at) })
                          : null}
                  </p>
                  {subscription.managed_by_admin && (
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                      {t("client.managed_by_admin")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {canUpgrade && !subscription.managed_by_admin && (
                  <>
                    <Button onClick={() => setShowChange(true)}>
                      <RefreshCw className="mr-1 h-4 w-4" /> {t("client.change_plan")}
                    </Button>
                    <Button variant="outline" asChild>
                      <Link href="/app/pricing">
                        {t("client.view_plans")} <ArrowRight className="ml-1 h-4 w-4" />
                      </Link>
                    </Button>
                  </>
                )}
                {canCancel && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" disabled={canceling}>
                        {t("client.cancel_subscription")}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("client.cancel_subscription_confirm")}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t("client.cancel_subscription_warning")}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t("client.keep_subscription")}</AlertDialogCancel>
                        <AlertDialogAction onClick={cancel}>
                          {t("client.cancel_subscription")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={CreditCard}
          title={t("client.no_plan")}
          description={t("client.no_plan_desc")}
          action={
            <Button asChild>
              <Link href="/app/pricing">{t("client.view_plans")}</Link>
            </Button>
          }
        />
      )}

      {transactions.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="border-b px-6 py-4">
              <h3 className="text-base font-semibold">{t("subscription.billing_history")}</h3>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("subscription.col_date")}</TableHead>
                  <TableHead>{t("subscription.col_amount")}</TableHead>
                  <TableHead>{t("subscription.col_status")}</TableHead>
                  <TableHead className="text-right">{t("subscription.col_invoice")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap">{fmtDate(tx.created_at)}</TableCell>
                    <TableCell>
                      {fmtMoney(tx.amount_cents, tx.currency_code)}
                      {tx.refunded_cents ? (
                        <span className="ml-2 text-xs text-red-700 dark:text-red-400">
                          {t("subscription.refunded_note", {
                            amount: fmtMoney(tx.refunded_cents, tx.currency_code),
                          })}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn("capitalize", TX_STATUS_STYLE[tx.status])}
                      >
                        {tx.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {tx.invoice_url ? (
                        <a
                          href={tx.invoice_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand inline-flex items-center gap-1 text-xs hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" /> PDF
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="border-t px-4 py-3">
              <Link href="/app/billing" className="text-brand text-sm hover:underline">
                {t("subscription.view_full_billing")} →
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {subscription && transactions.length === 0 && (
        <Link
          href="/app/billing"
          className="text-brand inline-flex items-center gap-2 text-sm hover:underline"
        >
          <CreditCard className="h-4 w-4" /> {t("client.view_billing_history")}
        </Link>
      )}

      {subscription && (
        <ChangePlanDialog
          open={showChange}
          onOpenChange={setShowChange}
          subscription={subscription}
          plans={plans}
        />
      )}
    </div>
  )
}
