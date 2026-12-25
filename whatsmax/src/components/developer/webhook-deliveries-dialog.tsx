"use client"

import { useEffect, useState } from "react"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"
import { Check, X, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState } from "@/components/empty-state"
import { Webhook } from "lucide-react"
import type { DeliveryRow, WebhookRow } from "./webhooks-client"

export function WebhookDeliveriesDialog({
  endpoint,
  onClose,
}: {
  endpoint: WebhookRow | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<DeliveryRow[]>([])
  const [loadedFor, setLoadedFor] = useState<number | null>(null)
  // Derived rather than stored: raising a `loading` flag in the effect body
  // below would be a synchronous setState on every open.
  const loading = !!endpoint && loadedFor !== endpoint.id

  useEffect(() => {
    if (!endpoint) return
    const id = endpoint.id
    let active = true
    fetch(`/api/app/webhooks/${id}/deliveries`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((body) => {
        if (active) setRows(body.data ?? [])
      })
      .catch(() => active && setRows([]))
      .finally(() => active && setLoadedFor(id))
    return () => {
      active = false
    }
  }, [endpoint])

  return (
    <Dialog open={!!endpoint} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("webhook.deliveries_heading")}</DialogTitle>
          <DialogDescription className="truncate">{endpoint?.url}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title={t("webhook.no_deliveries")}
            description={t("webhook.no_deliveries_description")}
          />
        ) : (
          <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("webhook.col_event")}</TableHead>
                  <TableHead>{t("webhook.col_status")}</TableHead>
                  <TableHead>{t("webhook.col_attempts")}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t("webhook.col_delivered")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => {
                  const okStatus =
                    d.response_status != null &&
                    d.response_status >= 200 &&
                    d.response_status < 300
                  return (
                    <TableRow key={d.id}>
                      <TableCell>
                        <code className="text-xs">{d.event}</code>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={okStatus ? "default" : "secondary"}
                          className="gap-1"
                        >
                          {okStatus ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <X className="h-3 w-3" />
                          )}
                          {d.response_status ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{d.attempts}</TableCell>
                      <TableCell className="text-muted-foreground hidden text-sm sm:table-cell">
                        {d.delivered_at
                          ? format(new Date(d.delivered_at), "MMM d, HH:mm")
                          : "—"}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
