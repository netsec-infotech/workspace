"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Save, Radio, CheckCircle2, AlertCircle, PlugZap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

const FIELDS: { key: string; label: string; secret?: boolean; placeholder?: string }[] = [
  { key: "pusher_app_id", label: "App ID" },
  { key: "pusher_app_key", label: "Key" },
  { key: "pusher_app_secret", label: "Secret", secret: true },
  { key: "pusher_app_cluster", label: "Cluster", placeholder: "mt1" },
]

export function PusherClient({
  settings,
  enabled,
  configured,
}: {
  settings: Record<string, string>
  enabled: boolean
  configured: boolean
}) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>(settings)
  const [isEnabled, setIsEnabled] = useState(enabled)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  /** Triggers a throwaway event against the *saved* credentials. */
  async function test() {
    setTesting(true)
    const res = await fetch("/api/admin/pusher/test", { method: "POST" })
    setTesting(false)
    const b = await res.json().catch(() => ({}))
    if (res.ok) toast.success(b?.message || "Pusher connection successful.")
    else toast.error(b?.message || "Pusher connection failed.")
  }

  async function save() {
    setSaving(true)
    const res = await fetch("/api/admin/pusher", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pusher_app_id: values.pusher_app_id ?? "",
        pusher_app_key: values.pusher_app_key ?? "",
        pusher_app_secret: values.pusher_app_secret ?? "",
        pusher_app_cluster: values.pusher_app_cluster ?? "",
        pusher_enabled: isEnabled,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save Pusher settings.")
      return
    }
    toast.success("Pusher settings saved.")
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Realtime (Pusher)"
        description="Configure Pusher channels for live inbox messages and status updates."
      >
        <Button variant="outline" onClick={test} disabled={testing || saving}>
          {testing ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <PlugZap className="mr-2 h-4 w-4" />
          )}
          Test connection
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save changes
        </Button>
      </PageHeader>

      <PageOverview feature="admin-pusher" />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Radio className="text-muted-foreground h-4 w-4" /> Connection status
          </CardTitle>
          {configured ? (
            <Badge variant="default" className="gap-1">
              <CheckCircle2 className="h-3 w-3" /> Configured
            </Badge>
          ) : (
            <Badge variant="secondary" className="gap-1">
              <AlertCircle className="h-3 w-3" /> Not configured
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <Label htmlFor="pusher-enabled">Realtime enabled</Label>
            <Switch id="pusher-enabled" checked={isEnabled} onCheckedChange={setIsEnabled} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Credentials</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {FIELDS.map((f) => (
            <div key={f.key} className="grid gap-2 sm:grid-cols-[200px_1fr] sm:items-center">
              <Label className="flex items-center gap-2" htmlFor={`pusher-${f.key}`}>
                {f.label}
                {f.secret && <Badge variant="secondary">secret</Badge>}
              </Label>
              <Input
                id={`pusher-${f.key}`}
                type={f.secret ? "password" : "text"}
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                autoComplete="off"
              />
            </div>
          ))}
          <p className="text-muted-foreground text-sm">
            Leave the secret as •••• to keep the current value. The secret is stored encrypted.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
