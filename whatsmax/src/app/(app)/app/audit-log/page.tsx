import Link from "next/link"
import type { Prisma } from "@prisma/client"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { isManager } from "@/app/api/app/team/_shared"
import { formatInTz } from "@/lib/format-tz"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import { ExportButton } from "@/components/reports/export-button"
import { EmptyState } from "@/components/empty-state"
import { FileText, ShieldAlert } from "lucide-react"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("client.audit_log") }
}

const PER_PAGE = 30

/**
 * Client audit log — port of Client/AuditLogController@index: administrators
 * only (403 for staff), `action` LIKE + `user_id` filters, 30 per page, `meta`
 * shown per row.
 */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; action?: string; user_id?: string }>
}) {
  const user = await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page ?? "1") || 1)
  const actionFilter = (sp.action ?? "").trim()
  const userIdFilter = Number(sp.user_id ?? "") || null

  const isAdmin =
    user.client_role === "administrator" ||
    (workspaceId !== null && (await isManager(user.id, workspaceId)))
  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title={t("client.audit_admins_only")}
        description={t("client.audit_admins_only_description")}
      />
    )
  }

  // Client-scoped trail (AuditLogController: where client_id = user.client_id).
  const where: Prisma.AuditLogWhereInput = {
    ...(user.client_id ? { client_id: user.client_id } : { user_id: user.id }),
    ...(actionFilter ? { action: { contains: actionFilter } } : {}),
    ...(userIdFilter ? { user_id: userIdFilter } : {}),
  }

  const [total, rows, members] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true,
        action: true,
        auditable_type: true,
        auditable_id: true,
        meta: true,
        ip: true,
        url: true,
        created_at: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    user.client_id
      ? prisma.user.findMany({
          where: { client_id: user.client_id },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : Promise.resolve([{ id: user.id, name: user.name }]),
  ])

  const lastPage = Math.max(1, Math.ceil(total / PER_PAGE))
  const timezone = user.timezone

  const logs = rows.map((r) => ({
    id: r.id,
    action: r.action,
    auditable_type: r.auditable_type,
    auditable_id: r.auditable_id,
    meta: r.meta,
    ip: r.ip,
    url: r.url,
    actor: r.user ? r.user.name : null,
    created_at: r.created_at.toISOString(),
  }))

  function shortType(type: string | null) {
    if (!type) return "—"
    const parts = type.split("\\")
    return parts[parts.length - 1]
  }

  function metaText(meta: unknown): string {
    if (meta === null || meta === undefined) return ""
    if (typeof meta === "object") {
      const entries = Object.entries(meta as Record<string, unknown>)
      if (entries.length === 0) return ""
      return entries
        .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join(" · ")
    }
    return String(meta)
  }

  function pageHref(target: number) {
    const params = new URLSearchParams()
    params.set("page", String(target))
    if (actionFilter) params.set("action", actionFilter)
    if (userIdFilter) params.set("user_id", String(userIdFilter))
    return `/app/audit-log?${params.toString()}`
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("client.audit_log")}
        description={
          total === 1
            ? t("client.audit_recorded_events_one", { count: total })
            : t("client.audit_recorded_events_other", { count: total })
        }
      >
        {user.client_id ? (
          <ExportButton href="/api/app/reports/exports/audit-log" />
        ) : null}
      </PageHeader>

      <PageOverview feature="audit-log" />

      {/* Filters (AuditLog/Index.jsx:12-40): action LIKE + user select, GET form. */}
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label htmlFor="action" className="text-sm font-medium">
            {t("client.action")}
          </label>
          <Input
            id="action"
            name="action"
            defaultValue={actionFilter}
            placeholder={t("client.filter_by_action")}
            className="w-56"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="user_id" className="text-sm font-medium">
            {t("client.user")}
          </label>
          <select
            id="user_id"
            name="user_id"
            defaultValue={userIdFilter ?? ""}
            className="border-input bg-background h-9 w-56 rounded-md border px-3 text-sm"
          >
            <option value="">{t("client.all_users")}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("client.filter")}
        </Button>
        {(actionFilter || userIdFilter) && (
          <Button variant="ghost" size="sm" asChild>
            <Link href="/app/audit-log">{t("client.clear")}</Link>
          </Button>
        )}
      </form>

      {logs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t("client.no_audit_entries")}
          description={t("client.no_audit_entries_description")}
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("client.action")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("client.resource")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("client.user")}</TableHead>
                <TableHead className="hidden xl:table-cell">{t("client.details")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("client.ip")}</TableHead>
                <TableHead className="text-right">{t("client.date")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell>
                    <Badge variant="secondary">{log.action}</Badge>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {shortType(log.auditable_type)}
                    {log.auditable_id ? ` #${log.auditable_id}` : ""}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
                    {log.actor ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden max-w-xs truncate text-xs xl:table-cell">
                    {metaText(log.meta) || "—"}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs sm:table-cell">
                    {log.ip ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-right text-sm">
                    {formatInTz(log.created_at, timezone)}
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
            {t("pagination.page_of", { current: page, last: lastPage })}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} asChild={page > 1}>
              {page > 1 ? <Link href={pageHref(page - 1)}>{t("pagination.previous")}</Link> : <span>{t("pagination.previous")}</span>}
            </Button>
            <Button variant="outline" size="sm" disabled={page >= lastPage} asChild={page < lastPage}>
              {page < lastPage ? <Link href={pageHref(page + 1)}>{t("pagination.next")}</Link> : <span>{t("pagination.next")}</span>}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
