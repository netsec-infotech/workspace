"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Settings2, CheckCircle2, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandLogo } from "@/components/ui/brand-logo"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

export interface GatewayField {
  key: string
  label: string
  secret: boolean
  hint: string | null
}
export interface GatewayRow {
  gateway: string
  name: string
  enabled: boolean
  test_mode: boolean
  /** A secret is stored for the ACTIVE mode. */
  configured: boolean
  configured_test: boolean
  configured_live: boolean
  fields: GatewayField[]
  note: string | null
  webhook_url: string
}

type Mode = "test" | "live"
type CredentialSets = Record<Mode, Record<string, string>>

const EMPTY_SETS: CredentialSets = { test: {}, live: {} }

export function PaymentGatewaysClient({ gateways }: { gateways: GatewayRow[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [configuring, setConfiguring] = useState<GatewayRow | null>(null)
  const [creds, setCreds] = useState<CredentialSets>(EMPTY_SETS)
  const [tab, setTab] = useState<Mode>("test")
  const [formTestMode, setFormTestMode] = useState(true)
  const [formEnabled, setFormEnabled] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [loadingDialog, setLoadingDialog] = useState(false)
  const [savingDialog, setSavingDialog] = useState(false)

  async function patch(gateway: string, body: Record<string, unknown>) {
    setBusy(gateway)
    const res = await fetch(`/api/admin/payment-gateways/${gateway}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    setBusy(null)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save gateway.")
      return false
    }
    return true
  }

  async function toggleEnabled(g: GatewayRow, enabled: boolean) {
    if (await patch(g.gateway, { enabled })) {
      toast.success(`${g.name} ${enabled ? "enabled" : "disabled"}.`)
      router.refresh()
    }
  }
  async function toggleTestMode(g: GatewayRow, test_mode: boolean) {
    if (await patch(g.gateway, { test_mode })) {
      toast.success(`${g.name} switched to ${test_mode ? "test" : "live"} mode.`)
      router.refresh()
    }
  }

  async function openConfigure(g: GatewayRow) {
    setConfiguring(g)
    setCreds(EMPTY_SETS)
    setTab(g.test_mode ? "test" : "live")
    setFormTestMode(g.test_mode)
    setFormEnabled(g.enabled)
    setFormError(null)
    setLoadingDialog(true)
    // Load masked existing credentials so non-secret values show through.
    const res = await fetch(`/api/admin/payment-gateways/${g.gateway}`)
    if (res.ok) {
      const data = await res.json()
      setCreds({ test: data.credentials?.test ?? {}, live: data.credentials?.live ?? {} })
      setFormTestMode(!!data.test_mode)
      setFormEnabled(!!data.enabled)
      setTab(data.test_mode ? "test" : "live")
    } else {
      setFormError("Could not load the gateway configuration.")
    }
    setLoadingDialog(false)
  }

  async function saveCredentials() {
    if (!configuring) return
    setSavingDialog(true)
    setFormError(null)
    const res = await fetch(`/api/admin/payment-gateways/${configuring.gateway}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: formEnabled, test_mode: formTestMode, credentials: creds }),
    })
    setSavingDialog(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      const message = b?.message || "Could not save credentials."
      setFormError(message)
      // The enable guard names the mode whose secret is missing — show that tab.
      const field = Object.keys(b?.errors ?? {})[0] ?? ""
      if (field.includes(".live.")) setTab("live")
      else if (field.includes(".test.")) setTab("test")
      toast.error(message)
      return
    }
    toast.success(`${configuring.name} settings saved.`)
    setConfiguring(null)
    router.refresh()
  }

  async function copyWebhookUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Webhook URL copied.")
    } catch {
      toast.error("Could not copy. Select the URL and copy it manually.")
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment gateways"
        description="Enable the gateways your customers can pay with and store their credentials securely."
      />

      <PageOverview feature="admin-payment-gateways" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {gateways.map((g) => (
          <Card key={g.gateway}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2.5 text-base">
                <BrandLogo brand={g.gateway} label={g.name} size="sm" />
                {g.name}
              </CardTitle>
              {g.configured ? (
                <Badge variant="default" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Configured
                </Badge>
              ) : (
                <Badge variant="secondary">Not configured</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground text-sm">
                {g.enabled ? "Enabled" : "Disabled"} · {g.test_mode ? "Test mode" : "Live mode"}
              </p>
              <div className="flex items-center justify-between">
                <Label htmlFor={`enabled-${g.gateway}`}>Enabled</Label>
                <Switch
                  id={`enabled-${g.gateway}`}
                  checked={g.enabled}
                  disabled={busy === g.gateway}
                  onCheckedChange={(v) => toggleEnabled(g, v)}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor={`test-${g.gateway}`}>Test mode</Label>
                <Switch
                  id={`test-${g.gateway}`}
                  checked={g.test_mode}
                  disabled={busy === g.gateway}
                  onCheckedChange={(v) => toggleTestMode(g, v)}
                />
              </div>
              <Button variant="outline" className="w-full" onClick={() => openConfigure(g)}>
                <Settings2 className="mr-2 h-4 w-4" /> Configure
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!configuring} onOpenChange={(v) => !v && setConfiguring(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Configure {configuring?.name}</DialogTitle>
            <DialogDescription>
              Test and live credentials are stored separately and encrypted. Leave a secret field as
              •••• (or blank) to keep the current value.
            </DialogDescription>
          </DialogHeader>

          {loadingDialog ? (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : (
            configuring && (
              <div className="space-y-5">
                {formError && (
                  <div
                    role="alert"
                    className="border-destructive/40 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm"
                  >
                    {formError}
                  </div>
                )}

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Label htmlFor="gw-test-mode">Test mode</Label>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      When on, the test credentials are used. Turn off to charge real payments with the
                      live credentials.
                    </p>
                  </div>
                  <Switch id="gw-test-mode" checked={formTestMode} onCheckedChange={setFormTestMode} />
                </div>

                <Tabs value={tab} onValueChange={(v) => setTab(v as Mode)}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="test">
                      Test credentials{formTestMode ? " (active)" : ""}
                    </TabsTrigger>
                    <TabsTrigger value="live">
                      Live credentials{!formTestMode ? " (active)" : ""}
                    </TabsTrigger>
                  </TabsList>
                  {(["test", "live"] as Mode[]).map((mode) => (
                    <TabsContent key={mode} value={mode} className="space-y-3 pt-3">
                      {configuring.fields.map((f) => {
                        const id = `gw-${mode}-${f.key}`
                        return (
                          <div key={f.key} className="space-y-1.5">
                            <Label htmlFor={id}>{f.label}</Label>
                            <Input
                              id={id}
                              type={f.secret ? "password" : "text"}
                              value={creds[mode][f.key] ?? ""}
                              onChange={(e) =>
                                setCreds((c) => ({
                                  ...c,
                                  [mode]: { ...c[mode], [f.key]: e.target.value },
                                }))
                              }
                              autoComplete="off"
                            />
                            {f.hint && <p className="text-muted-foreground text-xs">{f.hint}</p>}
                          </div>
                        )
                      })}
                    </TabsContent>
                  ))}
                </Tabs>

                <div className="space-y-1.5">
                  <Label htmlFor="gw-webhook-url">Webhook endpoint</Label>
                  <div className="flex gap-2">
                    <Input
                      id="gw-webhook-url"
                      readOnly
                      value={configuring.webhook_url}
                      className="font-mono text-xs"
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Copy webhook URL"
                      onClick={() => copyWebhookUrl(configuring.webhook_url)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Register this URL in the {configuring.name} dashboard so payments and renewals are
                    recorded.
                  </p>
                </div>

                {configuring.note && (
                  <div className="bg-muted/60 rounded-md border px-3 py-2 text-sm">
                    <strong>Note:</strong> {configuring.note}
                  </div>
                )}

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Label htmlFor="gw-enabled">Enabled</Label>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Customers can only pay with enabled gateways. A secret key for the active mode is
                      required.
                    </p>
                  </div>
                  <Switch id="gw-enabled" checked={formEnabled} onCheckedChange={setFormEnabled} />
                </div>
              </div>
            )
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfiguring(null)}>
              Cancel
            </Button>
            <Button onClick={saveCredentials} disabled={savingDialog || loadingDialog}>
              {savingDialog && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
