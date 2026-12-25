"use client"

import Link from "next/link"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"
import { CreditCard, Download, Package } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import type { TransactionPage } from "@/modules/billing/service"

const STATUS_STYLE: Record<string, string> = {
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  succeeded: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  refunded: "bg-red-500/15 text-red-700 dark:text-red-400",
  pending: "bg-muted text-muted-foreground",
}

function fmtMoney(cents: number, currency: string | null): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: (currency || "USD").toUpperCase(),
  }).format((cents || 0) / 100)
}

export function BillingClient({
  transactions: page,
  currentPlan,
  checkoutSuccess,
}: {
  transactions: TransactionPage
  currentPlan: { name: string; status: string; renews_at: string | null } | null
  checkoutSuccess?: boolean
}) {
  const { t } = useTranslation()
  const transactions = page.data
  return (
    <div className="space-y-6">
      {checkoutSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300">
          {t("subscription.checkout_success")}
        </div>
      )}

      <PageHeader title={t("subscription.billing")} description={t("client.billing_history")}>
        <Button asChild>
          <Link href="/app/pricing">
            <CreditCard className="mr-1 h-4 w-4" /> {t("client.view_plans")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="billing" />

      {currentPlan && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <span className="bg-brand-gradient-soft text-brand flex h-10 w-10 items-center justify-center rounded-lg">
                <Package className="h-5 w-5" />
              </span>
              <div>
                <p className="font-medium">{currentPlan.name}</p>
                <p className="text-muted-foreground text-xs">
                  {currentPlan.renews_at
                    ? t("subscription.renews_on", {
                        date: format(new Date(currentPlan.renews_at), "PP"),
                      })
                    : t("client.current_plan")}
                </p>
              </div>
            </div>
            <Badge variant="secondary" className={cn("capitalize", STATUS_STYLE[currentPlan.status])}>
              {currentPlan.status}
            </Badge>
          </CardContent>
        </Card>
      )}

      {transactions.length === 0 ? (
        <EmptyState
          icon={Package}
          title={t("client.no_payments")}
          description={t("client.no_payments_desc")}
          action={
            <Button asChild variant="outline">
              <Link href="/app/pricing">{t("client.view_plans")}</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("client.date")}</TableHead>
                  <TableHead>{t("client.amount")}</TableHead>
                  <TableHead>{t("client.plan")}</TableHead>
                  <TableHead>{t("client.status")}</TableHead>
                  <TableHead className="text-right">{t("client.invoice")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap">
                      {format(new Date(tx.created_at), "PP")}
                    </TableCell>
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
                    <TableCell className="text-muted-foreground">{tx.plan?.name ?? "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn("capitalize", STATUS_STYLE[tx.status])}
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
                          <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {transactions.length > 0 && page.last_page > 1 && (
        <div className="flex justify-center gap-2">
          {page.page > 1 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/app/billing?page=${page.page - 1}`}>{t("pagination.previous")}</Link>
            </Button>
          )}
          <span className="text-muted-foreground self-center text-xs">
            {t("pagination.page_of", { current: page.page, last: page.last_page })}
          </span>
          {page.page < page.last_page && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/app/billing?page=${page.page + 1}`}>{t("pagination.next")}</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
