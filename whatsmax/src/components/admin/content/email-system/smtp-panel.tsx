"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Lock, Mail, Pencil, Plus, Send, Server, Settings, Trash2, User, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import { ENCRYPTION_OPTIONS, type SmtpConfig } from "./shared"

interface SmtpForm {
  host: string
  port: number
  username: string
  password: string
  encryption: string
  from_email: string
  from_name: string
  activate: boolean
}

// Same defaults as the Laravel add dialog (Admin/EmailSystem/Index.jsx).
const EMPTY_FORM: SmtpForm = {
  host: "smtp.gmail.com",
  port: 587,
  username: "",
  password: "",
  encryption: "tls",
  from_email: "",
  from_name: "",
  activate: false,
}

/** `null` = the active configuration, whichever it is. */
type TestTarget = { config: SmtpConfig | null }

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null)
  return body?.message || fallback
}

export function SmtpPanel({ configurations }: { configurations: SmtpConfig[] }) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<SmtpConfig | null>(null)
  const [form, setForm] = useState<SmtpForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SmtpConfig | null>(null)
  const [activatingId, setActivatingId] = useState<number | null>(null)
  const [testTarget, setTestTarget] = useState<TestTarget | null>(null)
  const [testEmail, setTestEmail] = useState("")
  const [testing, setTesting] = useState(false)

  const hasActive = configurations.some((c) => c.is_active)

  function openCreate() {
    setEditing(null)
    // The very first configuration is the obvious one to send through.
    setForm({ ...EMPTY_FORM, activate: configurations.length === 0 })
    setDialogOpen(true)
  }

  function openEdit(c: SmtpConfig) {
    setEditing(c)
    setForm({
      host: c.host,
      port: c.port,
      username: c.username,
      password: "",
      encryption: c.encryption,
      from_email: c.from_email,
      from_name: c.from_name,
      activate: c.is_active,
    })
    setDialogOpen(true)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch(
      editing ? `/api/admin/email-system/smtp/${editing.id}` : "/api/admin/email-system/smtp",
      {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      }
    )
    setSaving(false)
    if (!res.ok) {
      toast.error(await errorMessage(res, "Could not save the SMTP configuration."))
      return
    }
    toast.success(editing ? "SMTP configuration updated." : "SMTP configuration added.")
    setDialogOpen(false)
    router.refresh()
  }

  async function activate(c: SmtpConfig) {
    setActivatingId(c.id)
    const res = await fetch(`/api/admin/email-system/smtp/${c.id}/activate`, { method: "POST" })
    setActivatingId(null)
    if (!res.ok) {
      toast.error(await errorMessage(res, "Could not activate the SMTP configuration."))
      return
    }
    toast.success("SMTP configuration activated.")
    router.refresh()
  }

  async function remove(c: SmtpConfig) {
    const res = await fetch(`/api/admin/email-system/smtp/${c.id}`, { method: "DELETE" })
    setDeleteTarget(null)
    if (!res.ok) {
      toast.error(await errorMessage(res, "Could not remove the SMTP configuration."))
      return
    }
    toast.success("SMTP configuration removed.")
    router.refresh()
  }

  async function sendTest(e: React.FormEvent) {
    e.preventDefault()
    if (!testTarget) return
    setTesting(true)
    const res = await fetch("/api/admin/email-system/smtp/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, id: testTarget.config?.id }),
    })
    setTesting(false)
    if (!res.ok) {
      toast.error(await errorMessage(res, "Could not send the test email."))
      return
    }
    toast.success("Test email sent successfully.")
    setTestTarget(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="outline"
          disabled={!hasActive}
          title={hasActive ? undefined : "Activate a configuration first"}
          onClick={() => setTestTarget({ config: null })}
        >
          <Send className="mr-2 h-4 w-4" /> Send test email
        </Button>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add configuration
        </Button>
      </div>

      {configurations.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No SMTP configuration yet"
          description="Add an SMTP server so the platform can send real email. Until then mail uses the server's default transport."
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Add configuration
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {configurations.map((c) => (
            <SmtpCard
              key={c.id}
              config={c}
              activating={activatingId === c.id}
              onEdit={() => openEdit(c)}
              onDelete={() => setDeleteTarget(c)}
              onActivate={() => activate(c)}
              onTest={() => setTestTarget({ config: c })}
            />
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={save} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? "Update SMTP configuration" : "Add SMTP configuration"}</DialogTitle>
              <DialogDescription>
                {editing
                  ? `Editing ${editing.summary}.`
                  : "Connection details for the server that sends the platform's email."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="smtp-host">SMTP host *</Label>
                <Input
                  id="smtp-host"
                  required
                  maxLength={255}
                  value={form.host}
                  placeholder="smtp.example.com"
                  onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="smtp-port">Port *</Label>
                <Input
                  id="smtp-port"
                  type="number"
                  required
                  min={1}
                  max={65535}
                  value={form.port}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, port: parseInt(e.target.value, 10) || 587 }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="smtp-username">Username *</Label>
                <Input
                  id="smtp-username"
                  required
                  maxLength={255}
                  autoComplete="off"
                  value={form.username}
                  placeholder="you@example.com"
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="smtp-password">{editing ? "Password" : "Password *"}</Label>
                <Input
                  id="smtp-password"
                  type="password"
                  required={!editing}
                  maxLength={255}
                  autoComplete="new-password"
                  value={form.password}
                  placeholder={editing ? "Leave blank to keep the current password" : ""}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="smtp-encryption">Encryption *</Label>
              <Select
                value={form.encryption}
                onValueChange={(v) => setForm((f) => ({ ...f, encryption: v }))}
              >
                <SelectTrigger id="smtp-encryption">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ENCRYPTION_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="smtp-from-email">From email *</Label>
                <Input
                  id="smtp-from-email"
                  type="email"
                  required
                  value={form.from_email}
                  placeholder="no-reply@example.com"
                  onChange={(e) => setForm((f) => ({ ...f, from_email: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="smtp-from-name">From name *</Label>
                <Input
                  id="smtp-from-name"
                  required
                  maxLength={255}
                  value={form.from_name}
                  placeholder="Your company"
                  onChange={(e) => setForm((f) => ({ ...f, from_name: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label htmlFor="smtp-activate">Use this configuration</Label>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Only one configuration is active at a time — turning this on switches the others off.
                </p>
              </div>
              <Switch
                id="smtp-activate"
                checked={form.activate}
                onCheckedChange={(v) => setForm((f) => ({ ...f, activate: v }))}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Update configuration" : "Save configuration"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this SMTP configuration?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.summary} will be removed permanently.
              {deleteTarget?.is_active &&
                " It is the active configuration — email will fall back to the server's default transport until you activate another one."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && remove(deleteTarget)}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!testTarget} onOpenChange={(v) => !v && setTestTarget(null)}>
        <DialogContent>
          <form onSubmit={sendTest} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Send a test email</DialogTitle>
              <DialogDescription>
                {testTarget?.config
                  ? `Sends a short message through ${testTarget.config.summary}${
                      testTarget.config.is_active ? "" : " without activating it"
                    }.`
                  : "Sends a short message through the active SMTP configuration."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="smtp-test-email">Send to *</Label>
              <Input
                id="smtp-test-email"
                type="email"
                required
                placeholder="you@example.com"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTestTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={testing || !testEmail}>
                {testing ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-2 h-4 w-4" />
                )}
                Send test
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SmtpCard({
  config: c,
  activating,
  onEdit,
  onDelete,
  onActivate,
  onTest,
}: {
  config: SmtpConfig
  activating: boolean
  onEdit: () => void
  onDelete: () => void
  onActivate: () => void
  onTest: () => void
}) {
  const details = [
    { icon: Server, label: "SMTP host", value: c.host },
    { icon: Settings, label: "Port", value: String(c.port) },
    { icon: Lock, label: "Encryption", value: c.encryption.toUpperCase() },
    { icon: User, label: "Username", value: c.username },
    { icon: Mail, label: "From email", value: c.from_email },
    { icon: Mail, label: "From name", value: c.from_name },
  ]

  return (
    <div
      className={cn(
        "bg-card shadow-soft overflow-hidden rounded-xl border",
        c.is_active && "ring-1 ring-emerald-500/30"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
              c.is_active
                ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400"
                : "bg-muted text-muted-foreground"
            )}
          >
            <Server className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold">{c.summary}</p>
            <Badge variant={c.is_active ? "default" : "secondary"}>
              {c.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Send a test email" onClick={onTest}>
            <Send className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive h-8 w-8"
            title="Remove"
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          {!c.is_active && (
            <Button variant="outline" size="sm" className="ml-1" disabled={activating} onClick={onActivate}>
              {activating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="mr-1.5 h-3.5 w-3.5" />
              )}
              Activate
            </Button>
          )}
        </div>
      </div>

      <dl className="bg-border grid grid-cols-2 gap-px border-t sm:grid-cols-3">
        {details.map(({ icon: Icon, label, value }) => (
          <div key={label} className="bg-card px-4 py-2.5">
            <dt className="text-muted-foreground mb-0.5 flex items-center gap-1 text-xs">
              <Icon className="h-3 w-3" aria-hidden /> {label}
            </dt>
            <dd className="truncate text-xs font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
