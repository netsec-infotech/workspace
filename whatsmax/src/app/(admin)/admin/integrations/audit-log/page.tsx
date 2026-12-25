import Link from "next/link"
import { format } from "date-fns"
import { ArrowLeft, ScrollText } from "lucide-react"
import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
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
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"

export const metadata = { title: "Integration audit log" }

const ACTION_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  create: "default",
  update: "secondary",
  enable: "default",
  disable: "secondary",
  test: "outline",
  rotate: "outline",
  delete: "destructive",
}

/** IntegrationConfigController@auditLogIndex — `->paginate(50)`. */
const PER_PAGE = 50

export default async function IntegrationAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  await requirePermissionPage("manage_integrations")

  const requested = Number.parseInt((await searchParams).page ?? "1", 10)
  const total = await prisma.integrationAuditLog.count()
  const lastPage = Math.max(1, Math.ceil(total / PER_PAGE))
  const page = Math.min(lastPage, Number.isFinite(requested) && requested > 0 ? requested : 1)

  const logs = await prisma.integrationAuditLog.findMany({
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
  })

  const adminIds = [...new Set(logs.map((l) => l.admin_user_id).filter((v): v is number => v != null))]
  const admins = adminIds.length
    ? await prisma.adminUser.findMany({
        where: { id: { in: adminIds } },
        select: { id: true, name: true },
      })
    : []
  const adminName = new Map(admins.map((a) => [a.id, a.name]))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integration audit log"
        description="Every configuration change, test and secret rotation on the integrations vault."
      >
        <Button variant="outline" asChild>
          <Link href="/admin/integrations">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to integrations
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="admin-audit-log" />

      {logs.length === 0 ? (
        <EmptyState icon={ScrollText} title="No audit entries yet" description="Changes will appear here as you configure integrations." />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Changed</TableHead>
                <TableHead>Admin</TableHead>
                <TableHead>IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const changed = Array.isArray(log.diff_json) ? (log.diff_json as string[]) : []
                return (
                  <TableRow key={log.id}>
                    <TableCell className="text-muted-foreground whitespace-nowrap text-sm">
                      {format(log.created_at, "MMM d, yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{log.provider ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={ACTION_VARIANT[log.action] ?? "secondary"} className="capitalize">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {changed.length ? changed.join(", ") : "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {log.admin_user_id ? (adminName.get(log.admin_user_id) ?? `#${log.admin_user_id}`) : "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {log.ip ?? "—"}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {lastPage > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-muted-foreground text-sm">
                Showing {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, total)} of {total}
              </p>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/admin/integrations/audit-log?page=${page - 1}`}>Previous</Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    Previous
                  </Button>
                )}
                {page < lastPage ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/admin/integrations/audit-log?page=${page + 1}`}>Next</Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    Next
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
