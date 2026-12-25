"use client"

import { useCallback, useEffect, useState } from "react"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Loader2, Play, RefreshCw, Webhook } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/empty-state"

/**
 * What the platform actually sent.
 *
 * Wiring a webhook up is mostly guesswork without this: the user pastes a URL
 * into Shopify, nothing happens, and there is nothing to look at. Here every
 * delivery is listed with its outcome, the payload it carried, and the token
 * paths pulled out of that payload — click one to copy the exact
 * `{{context.…}}` string a message node needs. "Replay" runs the current flow
 * against a real body instead of a made-up sample.
 */

interface Delivery {
  id: number
  status: string
  platform: string
  event: string | null
  error: string | null
  contact_id: number | null
  run_id: number | null
  created_at: string
  payload: Record<string, unknown>
  headers: Record<string, unknown>
  tokens: string[]
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  accepted: "default",
  ignored: "secondary",
  duplicate: "secondary",
  unauthorized: "destructive",
  invalid: "destructive",
  failed: "destructive",
}

export function WebhookDeliveriesDialog({
  open,
  onOpenChange,
  automationUuid,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  automationUuid: string
}) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Delivery[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [replaying, setReplaying] = useState(false)
  // Fetch bookkeeping kept out of the effect body: `reloadKey` asks for a
  // fetch, `loaded` marks one as finished, and loading is derived from both —
  // no synchronous setState while the dialog opens.
  const [reloadKey, setReloadKey] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const loading = open && !loaded

  useEffect(() => {
    if (!open) return
    let active = true
    fetch(`/api/app/automations/${automationUuid}/webhook-deliveries`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((body) => {
        if (!active) return
        const list: Delivery[] = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []
        setRows(list)
        setSelectedId((current) => (list.some((r) => r.id === current) ? current : (list[0]?.id ?? null)))
      })
      .catch(() => active && setRows([]))
      .finally(() => active && setLoaded(true))
    return () => {
      active = false
    }
  }, [open, reloadKey, automationUuid])

  const reload = useCallback(() => {
    setLoaded(false)
    setReloadKey((k) => k + 1)
  }, [])

  const selected = rows.find((r) => r.id === selectedId) ?? null

  async function replay(id: number) {
    setReplaying(true)
    try {
      const res = await fetch(`/api/app/automations/${automationUuid}/webhook-deliveries/${id}/replay`, {
        method: "POST",
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t("automation.webhook_replay_failed"))
        return
      }
      const runId = body?.data?.run_id ?? body?.run_id ?? null
      // No run id means the automation is paused or no longer webhook-triggered
      // — the delivery was fine, the flow just isn't listening.
      if (runId) toast.success(t("automation.webhook_replay_started"))
      else toast.warning(t("automation.webhook_replay_no_run"))
      reload()
    } finally {
      setReplaying(false)
    }
  }

  function copyToken(path: string) {
    void navigator.clipboard.writeText(`{{context.${path}}}`)
    toast.success(t("automation.webhook_token_copied"))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        // Closing invalidates the list so the next open shows fresh deliveries.
        if (!v) setLoaded(false)
        onOpenChange(v)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("automation.webhook_deliveries")}</DialogTitle>
          <DialogDescription>{t("automation.webhook_deliveries_description")}</DialogDescription>
        </DialogHeader>

        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </Button>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex justify-center py-12">
            <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title={t("automation.webhook_no_deliveries")}
            description={t("automation.webhook_no_deliveries_description")}
          />
        ) : (
          <div className="grid max-h-[60vh] grid-cols-1 gap-3 overflow-hidden md:grid-cols-[260px_1fr]">
            {/* Delivery list */}
            <div className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full rounded-lg border p-2 text-left text-[11px] transition ${
                    row.id === selectedId ? "border-primary bg-muted" : "hover:bg-muted/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={STATUS_VARIANT[row.status] ?? "outline"} className="text-[9.5px]">
                      {t(`automation.webhook_status_${row.status}`, row.status)}
                    </Badge>
                    <span className="text-muted-foreground">
                      {format(new Date(row.created_at), "MMM d, HH:mm")}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono">{row.event ?? "—"}</p>
                </button>
              ))}
            </div>

            {/* Detail */}
            <div className="max-h-[60vh] space-y-3 overflow-y-auto">
              {selected && (
                <>
                  {selected.error && (
                    <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                      {selected.error}
                    </p>
                  )}

                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    <span>{t("automation.webhook_detail_platform", { platform: selected.platform })}</span>
                    {selected.contact_id && <span>{t("automation.webhook_detail_contact", { id: selected.contact_id })}</span>}
                    {selected.run_id && <span>{t("automation.webhook_detail_run", { id: selected.run_id })}</span>}
                  </div>

                  {selected.tokens.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold">{t("automation.webhook_detail_tokens")}</p>
                      <div className="flex flex-wrap gap-1">
                        {selected.tokens.map((path) => (
                          <code
                            key={path}
                            onClick={() => copyToken(path)}
                            className="bg-background hover:border-primary cursor-pointer rounded border px-1.5 py-0.5 text-[9.5px]"
                            title={t("automation.webhook_token_copy_hint")}
                          >
                            {path}
                          </code>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold">{t("automation.webhook_detail_payload")}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void replay(selected.id)}
                        disabled={replaying}
                      >
                        {replaying ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {t("automation.webhook_replay")}
                      </Button>
                    </div>
                    <pre className="bg-muted max-h-64 overflow-auto rounded-lg border p-2 text-[10px] leading-relaxed">
                      {JSON.stringify(selected.payload, null, 2)}
                    </pre>
                  </div>

                  {Object.keys(selected.headers).length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold">{t("automation.webhook_detail_headers")}</p>
                      <pre className="bg-muted max-h-40 overflow-auto rounded-lg border p-2 text-[10px]">
                        {JSON.stringify(selected.headers, null, 2)}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
