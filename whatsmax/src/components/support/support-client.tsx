"use client"

import Link from "next/link"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"
import { LifeBuoy, Plus, MessageSquare, Clock, Tag, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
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
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"

export interface TicketRow {
  id: number
  subject: string
  status: string
  priority: string
  replies_count: number
  created_at: string
  updated_at: string
}

export const STATUS_STYLE: Record<string, string> = {
  open: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  closed: "bg-muted text-muted-foreground",
}

/** Translation keys per status (Support/Index.jsx `support_tickets.${status}`). */
export const STATUS_LABEL_KEY: Record<string, string> = {
  open: "support_tickets.open",
  in_progress: "support_tickets.in_progress",
  closed: "support_tickets.closed",
}

export const PRIORITY_STYLE: Record<string, string> = {
  urgent: "text-red-700 dark:text-red-400 font-semibold",
  high: "text-orange-700 dark:text-orange-400 font-medium",
  normal: "text-muted-foreground",
  low: "text-muted-foreground",
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Tag
  label: string
  value: number
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="bg-muted rounded-md p-2">
          <Icon className="text-muted-foreground h-4 w-4" />
        </div>
        <div>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          <p className="text-muted-foreground text-xs">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

export function SupportClient({
  tickets,
  stats,
  pagination,
}: {
  tickets: TicketRow[]
  stats: { total: number; open: number; in_progress: number; closed: number }
  /** 15 per page, like SupportTicketController@index. */
  pagination?: { page: number; last_page: number; total: number }
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("support_tickets.title")}
        description={t("support_tickets.subtitle")}
      >
        <Button asChild>
          <Link href="/app/support/create">
            <Plus className="mr-2 h-4 w-4" /> {t("support_tickets.new_ticket")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="support" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Tag} label={t("support_tickets.total")} value={stats.total} />
        <StatCard icon={LifeBuoy} label={t("support_tickets.open")} value={stats.open} />
        <StatCard icon={Clock} label={t("support_tickets.in_progress")} value={stats.in_progress} />
        <StatCard icon={XCircle} label={t("support_tickets.closed")} value={stats.closed} />
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title={t("support_tickets.no_tickets_yet")}
          description={t("support_tickets.no_tickets_desc")}
          action={
            <Button asChild>
              <Link href="/app/support/create">
                <Plus className="mr-2 h-4 w-4" /> {t("support_tickets.create_first")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("support_tickets.col_ticket")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("support_tickets.col_priority")}</TableHead>
                <TableHead>{t("support_tickets.col_status")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("support_tickets.col_replies")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("support_tickets.col_updated")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <div className="flex items-start gap-2">
                      <span className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                        #{row.id}
                      </span>
                      <Link
                        href={`/app/support/${row.id}`}
                        className="font-medium hover:underline"
                      >
                        {row.subject}
                      </Link>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <span className={cn("text-xs capitalize", PRIORITY_STYLE[row.priority] ?? PRIORITY_STYLE.normal)}>
                      {t(`support_tickets.priority_${row.priority}`, { defaultValue: row.priority })}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={cn(STATUS_STYLE[row.status] ?? STATUS_STYLE.open)}
                    >
                      {STATUS_LABEL_KEY[row.status] ? t(STATUS_LABEL_KEY[row.status]) : row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="text-muted-foreground flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span className="text-xs">{row.replies_count}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-xs tabular-nums md:table-cell">
                    {format(new Date(row.updated_at), "MMM d, yyyy")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {pagination && pagination.last_page > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            {t("support_tickets.page_of", {
              page: pagination.page,
              last: pagination.last_page,
              total: pagination.total,
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={pagination.page <= 1} asChild={pagination.page > 1}>
              {pagination.page > 1 ? (
                <Link href={`/app/support?page=${pagination.page - 1}`}>{t("common.previous")}</Link>
              ) : (
                <span>{t("common.previous")}</span>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.last_page}
              asChild={pagination.page < pagination.last_page}
            >
              {pagination.page < pagination.last_page ? (
                <Link href={`/app/support?page=${pagination.page + 1}`}>{t("common.next")}</Link>
              ) : (
                <span>{t("common.next")}</span>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
