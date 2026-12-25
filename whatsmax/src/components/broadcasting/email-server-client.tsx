"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { AlertCircle, BookOpen, CheckCircle, ChevronDown, ChevronUp, Eye, EyeOff, Loader2, Mail, Send, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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

/**
 * Email server — port of Pages/Broadcasting/EmailServer/Index.jsx: connected
 * banner, SMTP form (blank password keeps the stored one), remove, provider
 * setup presets and a test-email sender.
 */

interface Config {
  host: string
  port: number
  username: string
  encryption: string
  from_email: string
  from_name: string
  is_active: boolean
}

const SMTP_GUIDES = [
  {
    label: "Gmail / Google Workspace",
    preset: { host: "smtp.gmail.com", port: 587, encryption: "tls" },
    steps: [
      "Enable 2-Step Verification on your Google account.",
      "Go to myaccount.google.com → Security → App passwords.",
      'Generate an app password for "Mail".',
      "Use: host=smtp.gmail.com, port=587, encryption=TLS.",
      "Username = your Gmail address, Password = the app password.",
    ],
    link: "https://myaccount.google.com/apppasswords",
    linkLabel: "Generate App Password",
  },
  {
    label: "SendGrid",
    preset: { host: "smtp.sendgrid.net", port: 587, encryption: "tls", username: "apikey" },
    steps: [
      "Sign up at sendgrid.com.",
      'Go to Settings → API Keys → Create API Key with "Mail Send" permission.',
      "Use: host=smtp.sendgrid.net, port=587, encryption=TLS.",
      "Username = apikey (literally), Password = the API key you just created.",
    ],
    link: "https://app.sendgrid.com/settings/api_keys",
    linkLabel: "Open SendGrid API Keys",
  },
  {
    label: "Mailgun",
    preset: { host: "smtp.mailgun.org", port: 587, encryption: "tls" },
    steps: [
      "Sign up at mailgun.com and verify your domain.",
      "Go to Sending → Domains → select your domain → SMTP credentials.",
      "Use: host=smtp.mailgun.org, port=587, encryption=TLS.",
      "Username and password are shown in the SMTP credentials section.",
    ],
    link: "https://app.mailgun.com/app/sending/domains",
    linkLabel: "Open Mailgun Sending Domains",
  },
  {
    label: "Amazon SES",
    preset: { host: "email-smtp.us-east-1.amazonaws.com", port: 587, encryption: "tls" },
    steps: [
      "Log in to the AWS Console and open the SES service.",
      "Verify your domain or email address under Verified Identities.",
      "Go to SMTP Settings → Create SMTP Credentials (creates an IAM user).",
      "Use: host=email-smtp.<region>.amazonaws.com, port=587, encryption=TLS.",
      "Username and password are the SMTP credentials generated above.",
    ],
    link: "https://console.aws.amazon.com/ses/home",
    linkLabel: "Open Amazon SES Console",
  },
]

export function EmailServerClient({ config }: { config: Config | null }) {
  const router = useRouter()
  const hasConfig = !!config
  const [saving, setSaving] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [testEmail, setTestEmail] = useState("")
  const [testLoading, setTestLoading] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [form, setForm] = useState({
    host: config?.host ?? "",
    port: config?.port ?? 587,
    username: config?.username ?? "",
    password: "",
    encryption: config?.encryption ?? "tls",
    from_email: config?.from_email ?? "",
    from_name: config?.from_name ?? "",
    is_active: config?.is_active ?? true,
  })

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function save() {
    if (!hasConfig && !form.password) {
      toast.error("Enter the SMTP password.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/app/email-server", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, port: Number(form.port) }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        const firstError = body?.errors ? String(Object.values(body.errors).flat()[0] ?? "") : ""
        toast.error(firstError || body?.message || "Could not save SMTP settings.")
        return
      }
      toast.success(body.message || "Email server saved.")
      set("password", "")
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setConfirmRemove(false)
    const res = await fetch("/api/app/email-server", { method: "DELETE" })
    if (res.ok) {
      toast.success("Email server configuration removed.")
      router.refresh()
    } else {
      toast.error("Could not remove the configuration.")
    }
  }

  async function sendTest() {
    if (!testEmail) return
    setTestLoading(true)
    setTestResult(null)
    try {
      const res = await fetch("/api/app/email-server/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: testEmail }),
      })
      const body = await res.json().catch(() => ({}))
      setTestResult({ ok: res.ok, message: body?.message ?? (res.ok ? "Test email sent." : "Test email failed.") })
    } catch {
      setTestResult({ ok: false, message: "Test email failed." })
    } finally {
      setTestLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Email server" description="Send email campaigns from your own SMTP server." />
      <PageOverview feature="email-server" />

      {hasConfig && (
        <div className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
          <CheckCircle className="h-4 w-4" />
          <span>
            Connected to{" "}
            <strong>
              {config.host}:{config.port} ({config.encryption})
            </strong>
            {!config.is_active && <span className="text-muted-foreground"> — disabled</span>}
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4" /> {hasConfig ? "Update SMTP configuration" : "Add SMTP configuration"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>SMTP host *</Label>
              <Input value={form.host} onChange={(e) => set("host", e.target.value)} placeholder="smtp.example.com" />
            </div>
            <div className="space-y-2">
              <Label>Port *</Label>
              <Input type="number" min={1} max={65535} value={form.port} onChange={(e) => set("port", Number(e.target.value) || 587)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Encryption *</Label>
            <Select value={form.encryption} onValueChange={(v) => set("encryption", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tls">TLS (STARTTLS)</SelectItem>
                <SelectItem value="ssl">SSL</SelectItem>
                <SelectItem value="none">None</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Username *</Label>
              <Input value={form.username} onChange={(e) => set("username", e.target.value)} autoComplete="username" />
            </div>
            <div className="space-y-2">
              <Label>{hasConfig ? "Password (leave blank to keep)" : "Password *"}</Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  placeholder={hasConfig ? "•••••••• (unchanged)" : "••••••••"}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>From email *</Label>
              <Input type="email" value={form.from_email} onChange={(e) => set("from_email", e.target.value)} placeholder="noreply@yourdomain.com" />
            </div>
            <div className="space-y-2">
              <Label>From name *</Label>
              <Input value={form.from_name} onChange={(e) => set("from_name", e.target.value)} placeholder="Your Company" />
            </div>
          </div>
          {hasConfig && (
            <label className="flex cursor-pointer items-center gap-2 text-sm select-none">
              <Checkbox checked={form.is_active} onCheckedChange={(v) => set("is_active", v === true)} />
              Enable this SMTP server for campaigns
            </label>
          )}
          <div className="flex items-center gap-3 pt-2">
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? "Saving…" : hasConfig ? "Update configuration" : "Save configuration"}
            </Button>
            {hasConfig && (
              <Button variant="outline" onClick={() => setConfirmRemove(true)}>
                <Trash2 className="mr-2 h-4 w-4" /> Remove
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <SmtpSetupGuide onApply={(preset) => setForm((f) => ({ ...f, ...preset }))} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4" /> Send a test email
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            Sends a short message through the saved configuration to confirm the credentials work.
          </p>
          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm ${
                testResult.ok
                  ? "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                  : "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200"
              }`}
            >
              {testResult.ok ? <CheckCircle className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              {testResult.message}
            </div>
          )}
          <div className="flex gap-3">
            <Input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="recipient@example.com" />
            <Button variant="secondary" onClick={sendTest} disabled={testLoading || !testEmail || !hasConfig}>
              {testLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              {testLoading ? "Sending…" : "Send test"}
            </Button>
          </div>
          {!hasConfig && <p className="text-muted-foreground text-xs">Save an SMTP configuration first.</p>}
        </CardContent>
      </Card>

      <div className="space-y-1 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900/40 dark:bg-blue-900/20 dark:text-blue-300">
        <p className="font-medium">How it works</p>
        <ul className="list-inside list-disc space-y-0.5 text-blue-700 dark:text-blue-400">
          <li>Email campaigns are sent through this server when it is enabled.</li>
          <li>Without one, campaigns fall back to the platform&apos;s email settings.</li>
        </ul>
      </div>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the SMTP configuration?</AlertDialogTitle>
            <AlertDialogDescription>Email campaigns will fall back to the platform email settings.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function SmtpSetupGuide({ onApply }: { onApply: (preset: { host: string; port: number; encryption: string; username?: string }) => void }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const guide = SMTP_GUIDES[active]
  return (
    <Card>
      <CardContent className="pt-6">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 text-left">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <span className="text-sm font-semibold">Setup guide</span>
            <p className="text-muted-foreground mt-0.5 text-xs">Presets and steps for Gmail, SendGrid, Mailgun and Amazon SES.</p>
          </div>
          {open ? <ChevronUp className="text-muted-foreground h-4 w-4" /> : <ChevronDown className="text-muted-foreground h-4 w-4" />}
        </button>
        {open && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {SMTP_GUIDES.map((g, i) => (
                <Button key={g.label} type="button" size="sm" variant={active === i ? "default" : "secondary"} onClick={() => setActive(i)}>
                  {g.label}
                </Button>
              ))}
            </div>
            <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-900/40 dark:bg-blue-900/20">
              <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">{guide.label}</p>
              <ol className="space-y-1.5">
                {guide.steps.map((step, i) => (
                  <li key={i} className="flex gap-2 text-xs text-blue-700 dark:text-blue-400">
                    <span className="shrink-0 font-medium text-blue-500">{i + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="button" size="sm" variant="outline" onClick={() => onApply(guide.preset)}>
                  Apply preset
                </Button>
                {guide.link && (
                  <a href={guide.link} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">
                    {guide.linkLabel} →
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
