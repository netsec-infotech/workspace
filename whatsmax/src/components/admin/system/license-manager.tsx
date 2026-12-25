"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { toast } from "sonner"
import {
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Loader2,
  KeyRound,
  CheckCircle2,
  XCircle,
  Download,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { sanitizeHtml } from "@/lib/sanitize-html"

type LicenseType = "envato" | "non_envato" | "gumroad"

interface LicenseStatus {
  enabled: boolean
  activated: boolean
  verify_type: LicenseType
  verify_types: LicenseType[]
  masked_code: string | null
  product_id: string
  current_version: string
  verified_at: string | null
}

interface UpdateResult {
  ok: boolean
  update_available: boolean
  current_version: string
  version: string | null
  released_at: string | null
  summary: string | null
  changelog: string | null
  message: string
}

function typeCopy(type: LicenseType, t: TFunction) {
  const envato = type === "envato"
  return {
    envato,
    label: envato ? t("license.type_envato") : type === "gumroad" ? t("license.type_gumroad") : t("license.type_code"),
    placeholder: envato ? t("license.placeholder_envato") : t("license.placeholder_code"),
    nameLabel: envato ? t("license.name_envato") : t("license.name_optional"),
    nameRequired: envato,
    activateLabel: envato ? t("license.verify_activate") : t("license.activate_license"),
  }
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-all text-right font-medium">{value}</span>
    </div>
  )
}

export function LicenseManagerClient({ initial }: { initial: LicenseStatus }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [license, setLicense] = useState<LicenseStatus>(initial)
  const [checking, setChecking] = useState(false)
  const [update, setUpdate] = useState<UpdateResult | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const [activating, setActivating] = useState(false)
  const [form, setForm] = useState({
    license_code: "",
    client_name: "",
    verify_type: (initial.verify_type ?? "envato") as LicenseType,
  })

  const copy = typeCopy(license.verify_type, t)
  const formCopy = typeCopy(form.verify_type, t)

  const refreshStatus = useCallback(async () => {
    const res = await fetch("/api/admin/license", { cache: "no-store" })
    if (res.ok) setLicense(await res.json())
  }, [])

  const [applying, setApplying] = useState(false)
  const [applied, setApplied] = useState<{ ok: boolean; message: string; redeploy_required?: boolean } | null>(null)

  // License/Index.jsx "Install update" → license.apply-update.
  async function installUpdate() {
    if (!window.confirm(t("license.install_confirm"))) return
    setApplying(true)
    setApplied(null)
    try {
      const res = await fetch("/api/admin/license/apply-update", { method: "POST" })
      const body = await res.json().catch(() => ({}))
      const result = { ok: Boolean(res.ok && body?.ok), message: body?.message || (res.ok ? t("license.update_applied") : t("license.update_failed")), redeploy_required: body?.redeploy_required }
      setApplied(result)
      if (result.ok) {
        toast.success(result.message)
        await refreshStatus()
        await checkUpdate()
      } else {
        toast.error(result.message)
      }
    } catch {
      setApplied({ ok: false, message: t("license.update_failed") })
      toast.error(t("license.update_failed"))
    } finally {
      setApplying(false)
    }
  }

  const checkUpdate = useCallback(async () => {
    setChecking(true)
    setUpdate(null)
    try {
      const res = await fetch("/api/admin/license/check-update", { method: "POST" })
      setUpdate(await res.json())
    } catch {
      setUpdate({
        ok: false,
        update_available: false,
        current_version: license.current_version,
        version: null,
        released_at: null,
        summary: null,
        changelog: null,
        message: t("license.update_check_failed"),
      })
    } finally {
      setChecking(false)
    }
  }, [license.current_version, t])

  useEffect(() => {
    if (!(license.enabled && license.activated)) return
    // Defer to a timer so checkUpdate's setState calls don't run synchronously
    // in the effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      void checkUpdate()
    }, 0)
    return () => clearTimeout(timer)
  }, [license.enabled, license.activated, checkUpdate])

  async function activate(e: React.FormEvent) {
    e.preventDefault()
    setActivating(true)
    try {
      const res = await fetch("/api/admin/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body?.ok) {
        toast.success(body.message || t("license.activated"))
        setForm({ ...form, license_code: "", client_name: "" })
        await refreshStatus()
        router.refresh()
      } else {
        toast.error(body?.message || t("license.activation_failed"))
      }
    } finally {
      setActivating(false)
    }
  }

  async function deactivate() {
    setConfirmDeactivate(false)
    setDeactivating(true)
    try {
      const res = await fetch("/api/admin/license/deactivate", { method: "POST" })
      const body = await res.json().catch(() => ({}))
      if (body?.ok) toast.success(body.message || t("license.deactivated"))
      else toast.error(body?.message || t("license.deactivation_failed"))
      setUpdate(null)
      await refreshStatus()
      router.refresh()
    } finally {
      setDeactivating(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("license.title")} description={t("license.subtitle")} />

      <PageOverview feature="admin-license" />

      {/* License status */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("license.status_title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {!license.enabled ? (
            <div className="text-muted-foreground flex items-start gap-2 rounded-lg border border-dashed px-4 py-3 text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t("license.not_configured")}</span>
            </div>
          ) : (
            <div className="mb-2 flex items-center gap-2">
              {license.activated ? (
                <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">
                  <ShieldCheck className="mr-1 inline h-3.5 w-3.5" /> {t("common.active")}
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <ShieldAlert className="mr-1 inline h-3.5 w-3.5" /> {t("license.not_activated")}
                </Badge>
              )}
            </div>
          )}

          <div className="divide-y">
            <Row label={t("license.current_version")} value={license.current_version || "—"} />
            <Row label={copy.label} value={license.masked_code || "—"} />
            <Row label={t("license.product_id")} value={license.product_id || "—"} />
            <Row
              label={t("license.last_verified")}
              value={license.verified_at ? new Date(license.verified_at).toLocaleString() : t("license.never")}
            />
          </div>

          {license.enabled && license.activated && (
            <div className="mt-4">
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDeactivate(true)}
                disabled={deactivating}
              >
                {deactivating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("license.deactivate")}
              </Button>
              <p className="text-muted-foreground mt-2 text-xs">
                {t("license.deactivate_hint")}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Activate (only when configured but not activated) */}
      {license.enabled && !license.activated && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("license.activate_title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={activate} className="space-y-4">
              <div className="space-y-2">
                <Label>{t("license.code_type")}</Label>
                <div className="flex flex-wrap gap-2">
                  {license.verify_types.map((type) => (
                    <Button
                      key={type}
                      type="button"
                      size="sm"
                      variant={form.verify_type === type ? "default" : "outline"}
                      onClick={() => setForm((f) => ({ ...f, verify_type: type }))}
                    >
                      {typeCopy(type, t).label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>{formCopy.label}</Label>
                <Input
                  value={form.license_code}
                  onChange={(e) => setForm((f) => ({ ...f, license_code: e.target.value }))}
                  placeholder={formCopy.placeholder}
                />
              </div>

              <div className="space-y-2">
                <Label>{formCopy.nameLabel}</Label>
                <Input
                  value={form.client_name}
                  onChange={(e) => setForm((f) => ({ ...f, client_name: e.target.value }))}
                  required={formCopy.nameRequired}
                />
              </div>

              <Button
                type="submit"
                disabled={
                  activating ||
                  !form.license_code.trim() ||
                  (formCopy.nameRequired && !form.client_name.trim())
                }
              >
                {activating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                {formCopy.activateLabel}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Updates */}
      {license.enabled && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">{t("license.updates")}</CardTitle>
            <Button variant="outline" size="sm" onClick={checkUpdate} disabled={checking}>
              {checking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              {checking ? t("license.checking") : t("license.check_updates")}
            </Button>
          </CardHeader>
          <CardContent>
            {!update && (
              <p className="text-muted-foreground text-sm">
                {t("license.on_version", { version: license.current_version || "—" })}
              </p>
            )}

            {update && !update.ok && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{update.message || t("license.update_check_failed")}</span>
              </div>
            )}

            {update && update.ok && !update.update_available && (
              <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{update.message || t("license.latest_version")}</span>
              </div>
            )}

            {update && update.ok && update.update_available && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-primary text-primary-foreground">
                    <Download className="mr-1 inline h-3.5 w-3.5" /> {t("license.new_version", { version: update.version })}
                  </Badge>
                  {update.released_at && (
                    <span className="text-muted-foreground text-xs">{t("license.released", { date: update.released_at })}</span>
                  )}
                </div>
                {update.summary && <p className="text-sm">{update.summary}</p>}
                {update.changelog && (
                  <div
                    className="bg-muted/40 max-w-none rounded-lg border p-4 text-sm"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(update.changelog) }}
                  />
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" onClick={installUpdate} disabled={applying}>
                    {applying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                    {applying ? t("license.installing") : t("license.install_update")}
                  </Button>
                  <p className="text-muted-foreground text-xs">
                    {t("license.install_hint")}
                  </p>
                </div>
              </div>
            )}

            {applied && (
              <div
                className={
                  applied.ok
                    ? "mt-3 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300"
                    : "mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
                }
              >
                {applied.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                <span>
                  {applied.message}
                  {applied.ok && applied.redeploy_required && ` ${t("license.redeploy_note")}`}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmDeactivate} onOpenChange={setConfirmDeactivate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("license.confirm_deactivate_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("license.confirm_deactivate_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={deactivate}>{t("license.deactivate_short")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
