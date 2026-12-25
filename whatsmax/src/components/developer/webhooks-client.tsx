"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import {
  Webhook,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Check,
  X,
  Loader2,
  RefreshCw,
  Play,
  Copy,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { WebhookDeliveriesDialog } from "./webhook-deliveries-dialog"
import {
  WEBHOOK_EVENTS,
  type WebhookEvent,
} from "@/modules/developer/constants"

export interface DeliveryRow {
  id: number
  event: string
  response_status: number | null
  attempts: number
  delivered_at: string | null
  created_at: string
}
export interface WebhookRow {
  id: number
  url: string
  description: string | null
  events: string[]
  enabled: boolean
  created_at: string
  recent_deliveries: DeliveryRow[]
}

const EMPTY_FORM = {
  url: "",
  description: "",
  events: [] as WebhookEvent[],
  enabled: true,
}

export function WebhooksClient({ endpoints }: { endpoints: WebhookRow[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<WebhookRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [deleteTarget, setDeleteTarget] = useState<WebhookRow | null>(null)
  const [deliveriesFor, setDeliveriesFor] = useState<WebhookRow | null>(null)
  // Signing secret shown exactly once (on create / rotate) — WebhookEndpointController.
  const [revealedSecret, setRevealedSecret] = useState<{ url: string; secret: string; rotated: boolean } | null>(null)
  const [rotateTarget, setRotateTarget] = useState<WebhookRow | null>(null)
  const [testingId, setTestingId] = useState<number | null>(null)
  const [secretCopied, setSecretCopied] = useState(false)

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(ep: WebhookRow) {
    setEditing(ep)
    setForm({
      url: ep.url,
      description: ep.description ?? "",
      events: ep.events.filter((e): e is WebhookEvent =>
        (WEBHOOK_EVENTS as readonly string[]).includes(e)
      ),
      enabled: ep.enabled,
    })
    setDialogOpen(true)
  }

  function toggleEvent(e: WebhookEvent) {
    setForm((f) => ({
      ...f,
      events: f.events.includes(e) ? f.events.filter((x) => x !== e) : [...f.events, e],
    }))
  }

  async function submit() {
    setSaving(true)
    const payload = {
      url: form.url,
      description: form.description || null,
      events: form.events,
      enabled: form.enabled,
    }
    const res = await fetch(
      editing ? `/api/app/webhooks/${editing.id}` : "/api/app/webhooks",
      {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    )
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      const firstError = b?.errors ? Object.values(b.errors as Record<string, string[]>).flat()[0] : null
      toast.error(firstError || b?.message || t("webhook.save_failed"))
      return
    }
    const body = await res.json().catch(() => ({}))
    toast.success(editing ? t("webhook.endpoint_updated") : t("webhook.endpoint_created"))
    setDialogOpen(false)
    if (!editing && typeof body?.secret === "string") {
      setRevealedSecret({ url: body.url ?? form.url, secret: body.secret, rotated: false })
    }
    router.refresh()
  }

  async function rotateSecret() {
    if (!rotateTarget) return
    const target = rotateTarget
    setRotateTarget(null)
    const res = await fetch(`/api/app/webhooks/${target.id}/rotate-secret`, { method: "POST" })
    const b = await res.json().catch(() => ({}))
    if (!res.ok || typeof b?.secret !== "string") {
      toast.error(b?.message || t("webhook.rotate_failed"))
      return
    }
    setRevealedSecret({ url: target.url, secret: b.secret, rotated: true })
  }

  async function sendTest(ep: WebhookRow) {
    setTestingId(ep.id)
    const res = await fetch(`/api/app/webhooks/${ep.id}/test`, { method: "POST" })
    setTestingId(null)
    if (res.ok) {
      toast.success(t("webhook.test_queued"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("webhook.test_failed"))
    }
  }

  function copySecret() {
    if (!revealedSecret) return
    navigator.clipboard.writeText(revealedSecret.secret)
    setSecretCopied(true)
    toast.success(t("webhook.secret_copied"))
    setTimeout(() => setSecretCopied(false), 2000)
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/webhooks/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("webhook.endpoint_deleted"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("webhook.delete_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("webhook.title")}
        description={t("webhook.endpoints_subtitle")}
      >
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> {t("webhook.add_endpoint")}
        </Button>
      </PageHeader>

      <PageOverview feature="webhooks" />

      {endpoints.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title={t("webhook.no_endpoints")}
          description={t("webhook.no_endpoints_description")}
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> {t("webhook.add_endpoint")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {endpoints.map((ep) => (
            <Card key={ep.id}>
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          ep.enabled ? "bg-green-500" : "bg-muted-foreground/40"
                        }`}
                      />
                      <code className="truncate text-sm font-medium">{ep.url}</code>
                    </div>
                    {ep.description && (
                      <p className="text-muted-foreground mt-1 text-xs">{ep.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ep.events.length ? (
                        ep.events.map((e) => (
                          <code
                            key={e}
                            className="bg-muted rounded px-1.5 py-0.5 text-xs"
                          >
                            {e}
                          </code>
                        ))
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          {t("webhook.listening_all")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={t("webhook.send_test")}
                      disabled={testingId === ep.id}
                      onClick={() => sendTest(ep)}
                    >
                      {testingId === ep.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={t("webhook.rotate_secret")}
                      onClick={() => setRotateTarget(ep)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={t("webhook.view_deliveries")}
                      onClick={() => setDeliveriesFor(ep)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={t("common.edit")}
                      onClick={() => openEdit(ep)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive h-8 w-8"
                      title={t("common.delete")}
                      onClick={() => setDeleteTarget(ep)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {ep.recent_deliveries.length > 0 && (
                  <div className="border-t pt-3">
                    <p className="text-muted-foreground mb-1.5 text-xs">{t("webhook.recent_deliveries")}</p>
                    <div className="space-y-1">
                      {ep.recent_deliveries.map((d) => {
                        const okStatus =
                          d.response_status != null &&
                          d.response_status >= 200 &&
                          d.response_status < 300
                        return (
                          <div
                            key={d.id}
                            className="text-muted-foreground flex items-center gap-2 text-xs"
                          >
                            {okStatus ? (
                              <Check className="h-3 w-3 text-green-700 dark:text-green-400" />
                            ) : (
                              <X className="text-destructive h-3 w-3" />
                            )}
                            <code>{d.event}</code>
                            <span>{d.response_status ?? "—"}</span>
                            <span className="ml-auto">
                              {format(new Date(d.created_at), "MMM d, HH:mm")}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t("webhook.edit_endpoint") : t("webhook.new_endpoint")}</DialogTitle>
            <DialogDescription>
              {t("webhook.form_description")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("webhook.endpoint_url")}</Label>
              <Input
                type="url"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://your-app.com/webhooks"
              />
            </div>
            <div className="space-y-2">
              <Label>{t("webhook.description")}</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t("webhook.description_placeholder")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("webhook.events_label")}</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {WEBHOOK_EVENTS.map((e) => (
                  <label key={e} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.events.includes(e)}
                      onCheckedChange={() => toggleEvent(e)}
                    />
                    <span className="min-w-0">
                      <code className="text-xs">{e}</code>
                      <span className="text-muted-foreground block text-xs">
                        {t(`webhook.event_${e.replace(".", "_")}`)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                {t("webhook.events_hint")}
              </p>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="wh-enabled">{t("common.enabled")}</Label>
              <Switch
                id="wh-enabled"
                checked={form.enabled}
                onCheckedChange={(v) => setForm({ ...form, enabled: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submit} disabled={saving || !form.url.trim()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? t("webhook.update_endpoint") : t("webhook.create_endpoint")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <WebhookDeliveriesDialog
        endpoint={deliveriesFor}
        onClose={() => setDeliveriesFor(null)}
      />

      {/* Reveal-once signing secret (create / rotate) */}
      <Dialog open={!!revealedSecret} onOpenChange={(v) => !v && setRevealedSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{revealedSecret?.rotated ? t("webhook.secret_rotated") : t("webhook.endpoint_created_title")}</DialogTitle>
            <DialogDescription className="text-amber-700 dark:text-amber-400">
              {t("webhook.copy_secret_warning")}
            </DialogDescription>
          </DialogHeader>
          <p className="text-muted-foreground text-xs">
            {t("webhook.verify_hint_before")} <code>X-Webhook-Signature</code> (<code>t=&lt;unix&gt;,v1=&lt;hex&gt;</code>){" "}
            {t("webhook.verify_hint_middle")} <code>{"{t}.{body}"}</code> {t("webhook.verify_hint_after")}{" "}
            <code className="break-all">{revealedSecret?.url}</code>.
          </p>
          <div className="bg-muted flex items-center gap-2 rounded-lg p-3">
            <code className="flex-1 break-all font-mono text-xs">{revealedSecret?.secret}</code>
            <Button variant="outline" size="icon" className="shrink-0" onClick={copySecret}>
              {secretCopied ? (
                <Check className="h-4 w-4 text-green-700 dark:text-green-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setRevealedSecret(null)}>{t("ui.done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!rotateTarget} onOpenChange={(v) => !v && setRotateTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("webhook.rotate_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("webhook.rotate_description", { url: rotateTarget?.url })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={rotateSecret}>{t("webhook.rotate")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("webhook.delete_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("webhook.delete_description", { url: deleteTarget?.url })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
