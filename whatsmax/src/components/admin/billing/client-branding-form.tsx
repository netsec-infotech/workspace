"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Per-client white-label branding editor. Ports ClientBrandingController::update.
 * Uploads to POST /api/admin/clients/[id]/branding as multipart/form-data.
 */

interface Branding {
  id: number
  logo_url: string | null
  primary_color: string | null
  tagline: string | null
  custom_domain: string | null
  support_email: string | null
}

export function ClientBrandingForm({
  clientId,
  open,
  onOpenChange,
  onSaved,
}: {
  clientId: number
  open: boolean
  onOpenChange: (v: boolean) => void
  onSaved?: (b: Branding) => void
}) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [primaryColor, setPrimaryColor] = useState("#4f46e5")
  const [tagline, setTagline] = useState("")
  const [customDomain, setCustomDomain] = useState("")
  const [supportEmail, setSupportEmail] = useState("")
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    // Defer to a timer so setLoading(true) runs in a callback rather than
    // synchronously in the effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      setLoading(true)
      fetch(`/api/admin/clients/${clientId}/branding`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(t("admin.branding_load_failed")))))
        .then((j: { branding: Branding }) => {
          const b = j.branding
          setPrimaryColor(b.primary_color ?? "#4f46e5")
          setTagline(b.tagline ?? "")
          setCustomDomain(b.custom_domain ?? "")
          setSupportEmail(b.support_email ?? "")
          setLogoUrl(b.logo_url)
        })
        .catch((e) => toast.error(e.message))
        .finally(() => setLoading(false))
    }, 0)
    return () => clearTimeout(timer)
  }, [open, clientId, t])

  const submit = async () => {
    setSaving(true)
    try {
      const form = new FormData()
      form.set("primary_color", primaryColor)
      form.set("tagline", tagline)
      form.set("custom_domain", customDomain)
      form.set("support_email", supportEmail)
      const file = fileRef.current?.files?.[0]
      if (file) form.set("logo", file)

      const res = await fetch(`/api/admin/clients/${clientId}/branding`, {
        method: "POST",
        body: form,
      })
      const j = (await res.json().catch(() => ({}))) as { message?: string; branding?: Branding }
      if (!res.ok) throw new Error(j.message ?? t("admin.save_failed"))
      toast.success(j.message ?? t("admin.branding_updated"))
      if (j.branding) {
        setLogoUrl(j.branding.logo_url)
        onSaved?.(j.branding)
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("admin.save_failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.client_branding")}</DialogTitle>
          <DialogDescription>
            {t("admin.client_branding_desc")}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>{t("admin.branding_logo")}</Label>
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt={t("admin.branding_logo")} className="h-10 w-10 rounded object-contain" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded border text-muted-foreground">
                    <Upload className="h-4 w-4" />
                  </div>
                )}
                <Input ref={fileRef} type="file" accept="image/*" className="max-w-xs" />
              </div>
              <p className="text-xs text-muted-foreground">{t("admin.branding_logo_hint")}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="pc">{t("admin.branding_primary_color")}</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="pc"
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-10 rounded border"
                  />
                  <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="se">{t("admin.branding_support_email")}</Label>
                <Input
                  id="se"
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder={t("admin.branding_support_email_placeholder")}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="tg">{t("admin.branding_tagline")}</Label>
              <Input id="tg" value={tagline} onChange={(e) => setTagline(e.target.value)} />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cd">{t("admin.branding_custom_domain")}</Label>
              <Input
                id="cd"
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                placeholder={t("admin.branding_custom_domain_placeholder")}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={submit} disabled={saving || loading}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("admin.save_branding")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
