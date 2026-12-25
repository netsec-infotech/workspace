"use client"

import { useTransition } from "react"
import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import { format } from "date-fns"
import { LifeBuoy, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"

export interface TicketRow {
  id: number
  name: string
  email: string
  subject: string
  status: string
  priority: string
  replies_count: number
  user_name: string | null
  created_at: string
}

const STATUS_STYLE: Record<string, string> = {
  open: "bg-green-500/15 text-green-700 dark:text-green-400",
  in_progress: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  closed: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
}

function statusLabel(s: string) {
  return s.replace(/_/g, " ")
}

export function SupportListClient({
  tickets,
  stats,
  status,
}: {
  tickets: TicketRow[]
  stats: { total: number; open: number; in_progress: number; closed: number }
  status: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [isPending, startTransition] = useTransition()

  function changeStatus(value: string) {
    const next = value === "all" ? pathname : `${pathname}?status=${value}`
    startTransition(() => router.push(next))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support tickets"
        description="View and respond to customer support requests."
      >
        <Button asChild>
          <Link href="/admin/support/create">
            <Plus className="mr-2 h-4 w-4" /> New ticket
          </Link>
        </Button>
        <Select value={status} onValueChange={changeStatus}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </PageHeader>

      <PageOverview feature="admin-support" />

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Total" value={stats.total} />
        <Stat label="Open" value={stats.open} />
        <Stat label="In progress" value={stats.in_progress} />
        <Stat label="Closed" value={stats.closed} />
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No tickets"
          description="No support tickets match the current filter."
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subject</TableHead>
                <TableHead className="hidden md:table-cell">Requester</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Replies</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((t) => (
                <TableRow key={t.id} className="cursor-pointer">
                  <TableCell>
                    <Link href={`/admin/support/${t.id}`} className="font-medium hover:underline">
                      {t.subject}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="text-sm">{t.user_name ?? t.name}</div>
                    <div className="text-muted-foreground text-xs">{t.email}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={cn("capitalize", STATUS_STYLE[t.status])}>
                      {statusLabel(t.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{t.replies_count}</TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
                    {format(new Date(t.created_at), "MMM d, yyyy")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  )
}
