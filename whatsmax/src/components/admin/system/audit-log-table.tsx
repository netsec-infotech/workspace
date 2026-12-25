"use client"

import { useState, useCallback, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { Search, ListTree, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import type { AuditLogResult } from "@/app/api/admin/audit-log/route"

export function AuditLogTable({ initial }: { initial: AuditLogResult }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<AuditLogResult>(initial)
  const [action, setAction] = useState("")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)

  const load = useCallback(
    async (nextPage: number, actionFilter: string) => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(nextPage) })
        if (actionFilter.trim()) params.set("action", actionFilter.trim())
        const res = await fetch(`/api/admin/audit-log?${params.toString()}`, { cache: "no-store" })
        if (res.ok) setResult(await res.json())
      } finally {
        setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    // setState runs inside the timer callback rather than synchronously in the
    // effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      setPage(1)
      load(1, action)
    }, 300)
    return () => clearTimeout(timer)
  }, [action, load])

  function go(nextPage: number) {
    setPage(nextPage)
    load(nextPage, action)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("admin.audit_log")} description={t("admin.audit_log_desc")}>
        <div className="relative w-full sm:w-64">
          <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
          <Input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder={t("admin.filter_by_action")}
            className="pl-8"
          />
        </div>
      </PageHeader>

      <PageOverview feature="admin-audit-log" />

      {result.data.length === 0 ? (
        <EmptyState icon={ListTree} title={t("client.no_audit_entries")} description={t("admin.audit_entries_hint")} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("admin.col_actor")}</TableHead>
                  <TableHead>{t("admin.action")}</TableHead>
                  <TableHead>{t("admin.col_auditable")}</TableHead>
                  <TableHead>{t("admin.col_ip")}</TableHead>
                  <TableHead className="text-right">{t("admin.col_date")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.data.map((row) => {
                  const actor = row.actor_admin ?? row.user
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        {actor ? (
                          <div className="flex flex-col">
                            <span className="font-medium">{actor.name}</span>
                            <span className="text-muted-foreground text-xs">
                              {row.actor_admin ? t("admin.col_admin") : t("admin.col_user")} · {actor.email}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">{t("admin.actor_system")}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono">
                          {row.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {row.auditable_type ? (
                          <span className="font-mono">
                            {row.auditable_type.split("\\").pop()}
                            {row.auditable_id != null ? ` #${row.auditable_id}` : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono text-xs">{row.ip ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground text-right text-sm whitespace-nowrap">
                        {new Date(row.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {result.lastPage > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            {t("admin.pagination_summary", { page: result.page, lastPage: result.lastPage, total: result.total })}
          </p>
          <div className="flex items-center gap-2">
            {loading && <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />}
            <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => go(page - 1)}>
              {t("common.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= result.lastPage || loading}
              onClick={() => go(page + 1)}
            >
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
