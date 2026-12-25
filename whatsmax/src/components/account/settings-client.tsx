"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Bell, Download, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { TimezonePicker } from "@/components/ui/timezone-picker"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

/**
 * Settings page — port of Pages/client/Settings/Index.jsx: personal
 * preferences (language, display currency, timezone), the organisation block
 * (administrators only), the weekly digest toggle and the footer links to the
 * notification preferences and data export pages. The workspace card is
 * port-specific (the port is workspace-centric).
 */

const NO_CURRENCY = "__none__"
const NO_LOCALE = "__none__"

export function SettingsClient({
  workspace,
  preferences,
  client,
  canManage,
  digestEnabled,
  locales,
  currencies,
}: {
  workspace: { id: number; name: string; default_locale: string; currency_code: string | null }
  preferences: { locale: string | null; display_currency: string; timezone: string }
  client: { id: number; name: string; email: string | null; phone: string | null; address: string | null } | null
  canManage: boolean
  digestEnabled: boolean
  locales: { code: string; name: string }[]
  currencies: { code: string; symbol: string }[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const [locale, setLocale] = useState(preferences.locale ?? NO_LOCALE)
  const [displayCurrency, setDisplayCurrency] = useState(preferences.display_currency || "USD")
  const [timezone, setTimezone] = useState(preferences.timezone || "UTC")

  const [name, setName] = useState(workspace.name)
  const [defaultLocale, setDefaultLocale] = useState(workspace.default_locale || "en")
  const [currencyCode, setCurrencyCode] = useState(workspace.currency_code ?? NO_CURRENCY)

  const [clientName, setClientName] = useState(client?.name ?? "")
  const [clientEmail, setClientEmail] = useState(client?.email ?? "")
  const [clientPhone, setClientPhone] = useState(client?.phone ?? "")
  const [clientAddress, setClientAddress] = useState(client?.address ?? "")

  const [digest, setDigest] = useState(digestEnabled)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const payload: Record<string, unknown> = {
      locale: locale === NO_LOCALE ? null : locale,
      display_currency: displayCurrency,
      timezone,
      weekly_digest_enabled: digest,
    }
    if (canManage) {
      Object.assign(payload, {
        name,
        default_locale: defaultLocale,
        currency_code: currencyCode === NO_CURRENCY ? null : currencyCode,
      })
      if (client) {
        Object.assign(payload, {
          client_name: clientName,
          client_email: clientEmail || null,
          client_phone: clientPhone || null,
          client_address: clientAddress || null,
        })
      }
    }
    const res = await fetch("/api/app/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setSaving(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const firstErr =
        body?.errors && Object.values(body.errors)[0]
          ? (Object.values(body.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || body?.message || t("settings.save_failed"))
      return
    }
    toast.success(t("settings.saved"))
    router.refresh()
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("settings.page_title")} description={t("client.settings_subtitle")} />

      <PageOverview feature="settings" />

      <form onSubmit={onSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("client.preferences")}</CardTitle>
            <CardDescription>{t("settings.preferences_desc")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("client.language")}</label>
              <Select value={locale} onValueChange={setLocale}>
                <SelectTrigger>
                  <SelectValue placeholder={t("settings.locale_default")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LOCALE}>{t("settings.workspace_default")}</SelectItem>
                  {locales.map((l) => (
                    <SelectItem key={l.code} value={l.code}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("client.display_currency")}</label>
              <Select value={displayCurrency} onValueChange={setDisplayCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.code} {c.symbol ? `(${c.symbol})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-sm font-medium">{t("settings.timezone")}</label>
              <TimezonePicker value={timezone} onChange={setTimezone} />
              <p className="text-muted-foreground text-xs">
                {t("settings.timezone_hint")}
              </p>
            </div>
          </CardContent>
        </Card>

        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle>{t("settings.workspace")}</CardTitle>
              <CardDescription>{t("settings.workspace_desc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("workspaces.name_label")}</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-sm font-medium">{t("settings.default_language")}</label>
                  <Select value={defaultLocale} onValueChange={setDefaultLocale}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("settings.select_language")} />
                    </SelectTrigger>
                    <SelectContent>
                      {locales.map((l) => (
                        <SelectItem key={l.code} value={l.code}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">{t("settings.currency")}</label>
                  <Select value={currencyCode} onValueChange={setCurrencyCode}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("settings.select_currency")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CURRENCY}>{t("settings.no_currency")}</SelectItem>
                      {currencies.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} {c.symbol ? `(${c.symbol})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {canManage && client && (
          <Card>
            <CardHeader>
              <CardTitle>{t("client.organization")}</CardTitle>
              <CardDescription>{t("settings.organization_desc")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-sm font-medium">{t("client.organization_name")}</label>
                <Input value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("client.organization_email")}</label>
                <Input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("client.phone")}</label>
                <Input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-sm font-medium">{t("client.address")}</label>
                <Textarea
                  rows={2}
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-sm tracking-wide uppercase">{t("settings.email_reports")}</CardTitle>
          </CardHeader>
          <CardContent>
            <label className="flex cursor-pointer items-center gap-3">
              <Switch checked={digest} onCheckedChange={setDigest} />
              <span className="text-sm">
                {t("settings.weekly_digest_label")}
              </span>
            </label>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("client.save_settings")}
          </Button>
        </div>
      </form>

      <div className="space-y-3 border-t pt-6">
        <Link
          href="/app/settings/notifications"
          className="text-primary flex items-center gap-2 text-sm hover:underline"
        >
          <Bell className="h-4 w-4" /> {t("settings.manage_notifications_link")} →
        </Link>
        <Link
          href="/app/settings/data-export"
          className="text-primary flex items-center gap-2 text-sm hover:underline"
        >
          <Download className="h-4 w-4" /> {t("settings.export_data_link")} →
        </Link>
      </div>
    </div>
  )
}
