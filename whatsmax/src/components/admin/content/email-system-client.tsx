"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Pencil, Trash2, Mail, Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
import { SmtpPanel } from "./email-system/smtp-panel"
import { placeholderToken, type SmtpConfig, type TemplateRow } from "./email-system/shared"

export type { SmtpConfig, TemplateRow }

interface TemplateForm {
  name: string
  slug: string
  subject: string
  content: string
  enabled: boolean
}

const EMPTY_TEMPLATE: TemplateForm = {
  name: "",
  slug: "",
  subject: "",
  content: "",
  enabled: true,
}

export function EmailSystemClient({
  templates,
  smtpConfigurations,
}: {
  templates: TemplateRow[]
  smtpConfigurations: SmtpConfig[]
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Email system"
        description="Manage the SMTP servers the platform sends through and its transactional email templates."
      />

      <PageOverview feature="admin-email-system" />
      {/* Same tab order as Laravel's Admin/EmailSystem/Index.jsx: SMTP first. */}
      <Tabs defaultValue="smtp">
        <TabsList>
          <TabsTrigger value="smtp">SMTP</TabsTrigger>
          <TabsTrigger value="templates">Email templates</TabsTrigger>
        </TabsList>
        <TabsContent value="smtp" className="mt-4">
          <SmtpPanel configurations={smtpConfigurations} />
        </TabsContent>
        <TabsContent value="templates" className="mt-4">
          <TemplatesPanel templates={templates} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function TemplatesPanel({ templates }: { templates: TemplateRow[] }) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<TemplateRow | null>(null)
  const [form, setForm] = useState<TemplateForm>(EMPTY_TEMPLATE)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TemplateRow | null>(null)
  const [testTarget, setTestTarget] = useState<TemplateRow | null>(null)
  const [testEmail, setTestEmail] = useState("")
  const [testing, setTesting] = useState(false)

  async function sendTemplateTest() {
    if (!testTarget) return
    setTesting(true)
    const res = await fetch(`/api/admin/email-system/templates/${testTarget.id}/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail }),
    })
    setTesting(false)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(b?.message || "Test email sent.")
      setTestTarget(null)
      setTestEmail("")
    } else {
      toast.error(b?.message || "Could not send the test email.")
    }
  }

  const contentRef = useRef<HTMLTextAreaElement>(null)
  const placeholders = editing?.placeholders ?? []

  // Laravel copies the token to the clipboard; here it is also dropped into the
  // HTML body at the cursor when that field was the last one focused.
  function insertPlaceholder(name: string) {
    const token = placeholderToken(name)
    navigator.clipboard?.writeText(token).catch(() => {})
    const el = contentRef.current
    if (el && document.activeElement === el) {
      const start = el.selectionStart ?? el.value.length
      const end = el.selectionEnd ?? start
      setForm((f) => ({ ...f, content: f.content.slice(0, start) + token + f.content.slice(end) }))
      requestAnimationFrame(() => el.setSelectionRange(start + token.length, start + token.length))
      toast.success(`Inserted ${token}`)
      return
    }
    toast.success(`Copied ${token}`)
  }

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_TEMPLATE)
    setDialogOpen(true)
  }

  function openEdit(t: TemplateRow) {
    setEditing(t)
    setForm({
      name: t.name,
      slug: t.slug,
      subject: t.subject ?? "",
      content: t.content ?? "",
      enabled: t.enabled,
    })
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    const url = editing
      ? `/api/admin/email-system/templates/${editing.id}`
      : "/api/admin/email-system/templates"
    const body = editing ? form : { ...form, type: "email" }
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save template.")
      return
    }
    toast.success(editing ? "Template updated." : "Template created.")
    setDialogOpen(false)
    router.refresh()
  }

  async function remove(t: TemplateRow) {
    const res = await fetch(`/api/admin/email-system/templates/${t.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Template deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete template.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New template
        </Button>
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No email templates"
          description="Create a template to send transactional emails."
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> New template
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead className="hidden md:table-cell">Subject</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <p className="font-medium">{t.name}</p>
                    {t.description && (
                      <p className="text-muted-foreground mt-0.5 text-xs">{t.description}</p>
                    )}
                  </TableCell>
                  <TableCell className="max-h-96 font-mono text-sm">{t.slug}</TableCell>
                  <TableCell className="text-muted-foreground hidden max-w-xs truncate md:table-cell">
                    {t.subject ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.enabled ? "default" : "secondary"}>
                      {t.enabled ? "Enabled" : "Disabled"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Send a test copy"
                        onClick={() => setTestTarget(t)}
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-8 w-8"
                        onClick={() => setDeleteTarget(t)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit template: ${editing.name}` : "New template"}</DialogTitle>
            <DialogDescription>
              {editing
                ? editing.description || "Update this email template."
                : "Create a new email template."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Name</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Slug</Label>
                  <Input
                    value={form.slug}
                    placeholder="welcome_email"
                    disabled={Boolean(editing)}
                    onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  />
                </div>
              </div>
              {placeholders.length > 0 && (
                <div className="bg-muted/50 space-y-2 rounded-lg border p-3">
                  <p className="text-xs font-semibold">Available variables</p>
                  <div className="flex flex-wrap gap-1.5">
                    {placeholders.map((p) => (
                      <button
                        key={p}
                        type="button"
                        title="Click to copy"
                        // Keep focus in the body field so the token lands at the cursor.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertPlaceholder(p)}
                        className="bg-background hover:border-primary/50 hover:bg-primary/5 cursor-pointer rounded-md border px-2 py-0.5 font-mono text-xs transition-colors"
                      >
                        {placeholderToken(p)}
                      </button>
                    ))}
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Click a variable to copy it — or to insert it at the cursor while you are typing in
                    the HTML body. Each one is replaced with the real value when the email is sent.
                  </p>
                </div>
              )}
              <div className="space-y-2">
                <Label>Subject</Label>
                <Input
                  value={form.subject}
                  onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Content (HTML)</Label>
                <Textarea
                  ref={contentRef}
                  value={form.content}
                  onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                  rows={14}
                  className="font-mono text-sm"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="tpl-enabled" className="font-normal">
                  Enabled
                </Label>
                <Switch
                  id="tpl-enabled"
                  checked={form.enabled}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
                />
              </div>
            </div>
            {/* Live preview, as in Laravel's EditTemplateModal. Fully sandboxed: no scripts. */}
            <div className="bg-muted/40 flex min-h-[24rem] flex-col overflow-hidden rounded-lg border">
              <div className="bg-card border-b px-4 py-3">
                <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Email preview
                </p>
                {form.subject && (
                  <p className="text-muted-foreground mt-1 truncate text-xs">
                    <span className="font-medium">Subject:</span> {form.subject}
                  </p>
                )}
              </div>
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={
                  form.content ||
                  '<p style="color:#aaa;font-family:sans-serif;padding:24px;font-size:14px">No content yet.</p>'
                }
                className="w-full flex-1 border-0 bg-white"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the &ldquo;{deleteTarget?.name}&rdquo; template.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && remove(deleteTarget)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!testTarget} onOpenChange={(v) => !v && setTestTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send a test copy</DialogTitle>
            <DialogDescription>
              Sends &ldquo;{testTarget?.name}&rdquo; through the active SMTP configuration.
              Placeholders are left as-is so you can see the template itself.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="template-test-email">Recipient</Label>
            <Input
              id="template-test-email"
              type="email"
              placeholder="you@example.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestTarget(null)}>
              Cancel
            </Button>
            <Button onClick={sendTemplateTest} disabled={testing || !testEmail}>
              {testing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
