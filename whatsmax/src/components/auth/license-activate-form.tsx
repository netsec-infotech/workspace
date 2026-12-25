"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, KeyRound } from "lucide-react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type VerifyType = "envato" | "non_envato" | "gumroad"

/** lib/licenseLabels.js typeLabel — the short label for each verify type. */
const TYPE_LABEL_KEYS: Record<VerifyType, string> = {
  envato: "license.type_envato",
  non_envato: "license.type_non_envato",
  gumroad: "license.type_gumroad",
}

export interface LicenseFormValues {
  license_code: string
  verify_type: VerifyType
  client_name: string
}

/**
 * License activation fields — shared by the guest /license page
 * (License/Activate.jsx) and the installer's License step. The Envato buyer
 * name is only asked for the `envato` verify type, as in LicenseController.
 */
export function LicenseFields({
  values,
  onChange,
  verifyTypes,
  errors = {},
  disabled = false,
}: {
  values: LicenseFormValues
  onChange: (patch: Partial<LicenseFormValues>) => void
  verifyTypes: VerifyType[]
  errors?: Record<string, string>
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      {verifyTypes.length > 1 && (
        <div className="space-y-2">
          <Label>{t("license.type_label")}</Label>
          <Select
            value={values.verify_type}
            onValueChange={(v) => onChange({ verify_type: v as VerifyType })}
            disabled={disabled}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {verifyTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(TYPE_LABEL_KEYS[type])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="license_code">{t(TYPE_LABEL_KEYS[values.verify_type])}</Label>
        <Input
          id="license_code"
          value={values.license_code}
          onChange={(e) => onChange({ license_code: e.target.value })}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          autoComplete="off"
          disabled={disabled}
          aria-invalid={Boolean(errors.license_code)}
        />
        {errors.license_code && <p className="text-destructive text-xs">{errors.license_code}</p>}
      </div>

      {values.verify_type === "envato" && (
        <div className="space-y-2">
          <Label htmlFor="client_name">{t("license.envato_buyer_name")}</Label>
          <Input
            id="client_name"
            value={values.client_name}
            onChange={(e) => onChange({ client_name: e.target.value })}
            placeholder={t("license.envato_buyer_placeholder")}
            disabled={disabled}
            aria-invalid={Boolean(errors.client_name)}
          />
          {errors.client_name && <p className="text-destructive text-xs">{errors.client_name}</p>}
        </div>
      )}
    </div>
  )
}

/** Flatten a `{ errors: { field: [msg] } }` 422 body into field → first message. */
export function flattenErrors(body: unknown): Record<string, string> {
  const errors = (body as { errors?: Record<string, string[]> } | null)?.errors
  const flat: Record<string, string> = {}
  if (errors) for (const [k, v] of Object.entries(errors)) if (v?.[0]) flat[k] = v[0]
  return flat
}

/** Guest re-activation form (POST /api/license/activate) — License/Activate.jsx. */
export function LicenseActivateForm({
  reason,
  verifyType,
  verifyTypes,
}: {
  reason: string | null
  verifyType: VerifyType
  verifyTypes: VerifyType[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [values, setValues] = useState<LicenseFormValues>({
    license_code: "",
    verify_type: verifyType,
    client_name: "",
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setErrors({})
    try {
      const res = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        redirect?: string
      }
      if (!res.ok) {
        const flat = flattenErrors(body)
        setErrors(flat)
        if (!Object.keys(flat).length) toast.error(body.message || t("license.activation_failed"))
        return
      }
      toast.success(body.message || t("license.activated_thanks"))
      router.push(body.redirect || "/login")
      router.refresh()
    } catch {
      toast.error(t("common.could_not_reach_server"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {reason && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
          {reason}
        </div>
      )}
      <LicenseFields
        values={values}
        onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
        verifyTypes={verifyTypes}
        errors={errors}
        disabled={loading}
      />
      <Button type="submit" className="w-full" disabled={loading || !values.license_code.trim()}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
        {t("license.activate_license")}
      </Button>
    </form>
  )
}
