"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Plus,
  Loader2,
  Trash2,
  Pencil,
  FlaskConical,
  ScrollText,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Eye,
  EyeOff,
  RotateCcw,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Link2,
  HardDrive,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandLogo } from "@/components/ui/brand-logo"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { formatDateTimeTz } from "@/lib/format-tz"
import {
  CATEGORY_ORDER,
  PROVIDERS,
  canonicalSlug,
  isStorageSlug,
  oauthCallbackPath,
  providerDef,
  type ProviderDef,
} from "./integrations-catalog"
import { setupGuide, type SetupGuide } from "./integrations-guides"

export interface IntegrationRow {
  id: number
  provider: string
  canonical_provider: string
  label: string
  mode: "test" | "live"
  enabled: boolean
  is_default: boolean
  has_credentials: boolean
  configured: boolean
  set_keys: string[]
  visible_credentials: Record<string, string>
  has_webhook_secret: boolean
  last_test_status: "ok" | "fail" | "untested"
  last_test_message: string | null
  last_tested_at: string | null
  updated_at: string
}

const CUSTOM = "__custom__"

type FormState = {
  provider: string
  customProvider: string
  label: string
  mode: "test" | "live"
  enabled: boolean
  is_default: boolean
  webhook_secret: string
  credentials: Record<string, string>
}

const emptyForm: FormState = {
  provider: CUSTOM,
  customProvider: "",
  label: "",
  mode: "live",
  enabled: false,
  is_default: false,
  webhook_secret: "",
  credentials: {},
}

function TestStatus({ row }: { row: IntegrationRow }) {
  const badge =
    row.last_test_status === "ok" ? (
      <Badge variant="default" className="gap-1">
        <CheckCircle2 className="h-3 w-3" /> OK
      </Badge>
    ) : row.last_test_status === "fail" ? (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" /> Failed
      </Badge>
    ) : (
      <Badge variant="secondary" className="gap-1">
        <MinusCircle className="h-3 w-3" /> Untested
      </Badge>
    )
  return (
    <div className="max-w-64 space-y-1">
      {badge}
      {row.last_test_message && (
        <p
          className={
            row.last_test_status === "fail"
              ? "text-destructive text-xs break-words"
              : "text-muted-foreground text-xs break-words"
          }
        >
          {row.last_test_message}
        </p>
      )}
      {row.last_tested_at && (
        <p className="text-muted-foreground text-[11px]" suppressHydrationWarning>
          Tested {formatDateTimeTz(row.last_tested_at)}
        </p>
      )}
    </div>
  )
}

/** Password-style input with a show/hide toggle (Edit.jsx Eye/EyeOff). */
function SecretInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  id?: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-10 items-center justify-center"
        aria-label={shown ? "Hide value" : "Show value"}
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

/** OAuth redirect URL the admin must register with the platform (Edit.jsx CallbackUrlCard). */
function CallbackUrlCard({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    void navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Link2 className="text-primary h-4 w-4 shrink-0" />
        <div>
          <p className="text-sm font-medium">OAuth callback URL</p>
          <p className="text-muted-foreground text-xs">
            Register this exact redirect URL in the platform&apos;s app settings.
          </p>
        </div>
      </div>
      <div className="bg-muted mt-2 flex items-center gap-2 rounded-md px-3 py-2">
        <code className="flex-1 truncate text-xs">{url}</code>
        <Button type="button" variant="outline" size="sm" className="h-7 shrink-0" onClick={copy}>
          {copied ? (
            <>
              <Check className="mr-1 h-3.5 w-3.5 text-green-600" /> Copied
            </>
          ) : (
            <>
              <Copy className="mr-1 h-3.5 w-3.5" /> Copy
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

function Steps({ steps, offset = 0, appUrl }: { steps: string[]; offset?: number; appUrl: string }) {
  return (
    <ol className="space-y-1.5">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-2 text-xs">
          <span className="text-muted-foreground w-4 shrink-0 text-right font-semibold">
            {offset + i + 1}.
          </span>
          <span className="break-words">{step.replaceAll("{APP_URL}", appUrl)}</span>
        </li>
      ))}
    </ol>
  )
}

function Chips({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-muted-foreground mb-1 text-[10px] font-semibold tracking-wide uppercase">
        {title}
      </p>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <span
            key={item}
            className="bg-muted rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Collapsible per-provider setup guide (Edit.jsx SetupGuide). */
function SetupGuideCard({ guide, appUrl }: { guide: SetupGuide; appUrl: string }) {
  const [open, setOpen] = useState(false)
  const links = guide.links ?? (guide.link ? [{ href: guide.link, label: guide.linkLabel ?? guide.link }] : [])
  return (
    <div className="rounded-md border p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 text-left"
      >
        <BookOpen className="h-4 w-4 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Setup guide</p>
          <p className="text-muted-foreground truncate text-xs">{guide.title}</p>
        </div>
        {open ? (
          <ChevronUp className="text-muted-foreground h-4 w-4 shrink-0" />
        ) : (
          <ChevronDown className="text-muted-foreground h-4 w-4 shrink-0" />
        )}
      </button>
      {open && (
        <div className="bg-muted/50 mt-3 space-y-4 rounded-md border px-3 py-3">
          {guide.subtitle && <p className="text-xs font-medium">{guide.subtitle}</p>}
          {guide.sections ? (
            guide.sections.map((sec) => (
              <div key={sec.heading} className="space-y-2">
                <p className="border-b pb-1 text-xs font-bold tracking-wider uppercase">
                  {sec.heading}
                </p>
                {sec.note && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                    <span className="font-bold uppercase">Note</span> {sec.note}
                  </p>
                )}
                {sec.steps && <Steps steps={sec.steps} appUrl={appUrl} />}
                {sec.permissions && <Chips title="Required permissions" items={sec.permissions} />}
                {sec.webhookFields && <Chips title="Webhook fields" items={sec.webhookFields} />}
                {sec.steps2 && (
                  <Steps steps={sec.steps2} offset={sec.steps?.length ?? 0} appUrl={appUrl} />
                )}
              </div>
            ))
          ) : (
            <Steps steps={guide.steps ?? []} appUrl={appUrl} />
          )}
          {links.length > 0 && (
            <div className="flex flex-wrap gap-4 border-t pt-2">
              {links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary text-xs font-medium hover:underline"
                >
                  {l.label} →
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

type Group = { category: string; entries: { def: ProviderDef | null; rows: IntegrationRow[] }[] }

export function IntegrationsClient({
  integrations,
  appUrl,
}: {
  integrations: IntegrationRow[]
  appUrl: string
}) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<IntegrationRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<IntegrationRow | null>(null)
  const [rotateTarget, setRotateTarget] = useState<IntegrationRow | null>(null)
  const [rotating, setRotating] = useState(false)
  const [testingId, setTestingId] = useState<number | null>(null)

  const isCustom = form.provider === CUSTOM
  const def = isCustom ? undefined : providerDef(form.provider)
  const fields = def?.fields ?? []
  const guide = def ? setupGuide(def.provider) : undefined
  const callbackPath = def ? oauthCallbackPath(def.provider) : null
  const formIsStorage = !isCustom && isStorageSlug(form.provider)

  // The full catalogue is always listed, grouped by category, whether or not a
  // row exists yet (Laravel's Index does the same from IntegrationConfig::PROVIDERS).
  const groups = useMemo<Group[]>(() => {
    const out: Group[] = CATEGORY_ORDER.map((category) => ({
      category,
      entries: PROVIDERS.filter((p) => p.category === category).map((p) => ({
        def: p,
        rows: integrations.filter((r) => canonicalSlug(r.provider) === p.provider),
      })),
    })).filter((g) => g.entries.length > 0)

    const custom = integrations.filter((r) => !providerDef(r.provider))
    if (custom.length > 0) {
      out.push({ category: "Other", entries: custom.map((r) => ({ def: null, rows: [r] })) })
    }
    return out
  }, [integrations])

  function openCreate(p?: ProviderDef) {
    setEditing(null)
    setForm(
      p
        ? { ...emptyForm, provider: p.provider, label: p.label, enabled: p.provider === "storage_local" }
        : emptyForm
    )
    setDialogOpen(true)
  }

  function openEdit(row: IntegrationRow) {
    setEditing(row)
    const known = providerDef(row.provider)
    setForm({
      provider: known ? known.provider : CUSTOM,
      customProvider: known ? "" : row.provider,
      label: row.label,
      mode: row.mode,
      enabled: row.enabled,
      is_default: row.is_default,
      webhook_secret: "",
      credentials: { ...row.visible_credentials },
    })
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    const provider = isCustom ? form.customProvider.trim() : form.provider
    const payload = {
      provider,
      label: form.label.trim() || provider,
      mode: form.mode,
      enabled: form.enabled,
      is_default: form.is_default,
      credentials: form.credentials,
      ...(form.webhook_secret ? { webhook_secret: form.webhook_secret } : {}),
    }
    const url = editing ? `/api/admin/integrations/${editing.id}` : "/api/admin/integrations"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      const first = b?.errors ? (Object.values(b.errors)[0] as string[] | undefined)?.[0] : null
      toast.error(first || b?.message || "Could not save integration.")
      return
    }
    toast.success("Integration saved.")
    setDialogOpen(false)
    router.refresh()
  }

  async function patch(row: IntegrationRow, body: Record<string, unknown>, success: string) {
    const res = await fetch(`/api/admin/integrations/${row.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      toast.success(success)
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not update integration.")
    }
  }

  async function runTest(row: IntegrationRow) {
    setTestingId(row.id)
    const res = await fetch(`/api/admin/integrations/${row.id}/test`, { method: "POST" })
    setTestingId(null)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      if (b.ok) toast.success(b.message)
      else toast.error(b.message)
      router.refresh()
    } else {
      toast.error(b?.message || "Test failed.")
    }
  }

  async function rotate() {
    if (!rotateTarget) return
    setRotating(true)
    const res = await fetch(`/api/admin/integrations/${rotateTarget.id}/rotate`, { method: "POST" })
    setRotating(false)
    if (res.ok) {
      toast.success("Webhook secret rotated.")
      if (editing?.id === rotateTarget.id) setEditing({ ...editing, has_webhook_secret: true })
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not rotate the webhook secret.")
    }
    setRotateTarget(null)
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/integrations/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Integration deleted.")
      router.refresh()
    } else {
      toast.error("Could not delete integration.")
    }
    setDeleteTarget(null)
  }

  function renderRow(entryDef: ProviderDef | null, row: IntegrationRow) {
    const storage = isStorageSlug(row.provider)
    const legacy = canonicalSlug(row.provider) !== row.provider
    return (
      <TableRow key={row.id}>
        <TableCell>
          <div className="flex items-center gap-2.5">
            <BrandLogo
              brand={entryDef?.provider ?? row.provider}
              label={entryDef?.label ?? row.label}
              size="sm"
            />
            <div className="font-medium">{entryDef?.label ?? row.label}</div>
          </div>
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-1.5 font-mono text-xs">
            {row.provider}
            {legacy && (
              <Badge variant="outline" title={`Saved under a legacy slug — becomes ${row.canonical_provider} on the next save.`}>
                legacy slug
              </Badge>
            )}
            {row.is_default && <Badge variant="outline">Default</Badge>}
          </div>
        </TableCell>
        <TableCell className="capitalize">{row.mode}</TableCell>
        <TableCell>
          {row.configured ? (
            <Badge variant="secondary">Configured</Badge>
          ) : (
            <span className="text-muted-foreground text-sm">Not configured</span>
          )}
        </TableCell>
        <TableCell>
          <TestStatus row={row} />
        </TableCell>
        <TableCell>
          <Switch
            checked={row.enabled}
            onCheckedChange={(v) =>
              patch(row, { enabled: v }, `${row.label} ${v ? "enabled" : "disabled"}.`)
            }
            aria-label="Toggle enabled"
          />
        </TableCell>
        <TableCell className="text-right">
          <div className="flex justify-end gap-1">
            {storage && row.enabled && !row.is_default && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  patch(row, { is_default: true }, `${row.label} set as default storage.`)
                }
                title="Set as default storage"
              >
                <HardDrive className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              disabled={testingId === row.id}
              onClick={() => runTest(row)}
              title="Test connection"
            >
              {testingId === row.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FlaskConical className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => openEdit(row)}
              title="Configure"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive h-8 w-8"
              onClick={() => setDeleteTarget(row)}
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </TableCell>
      </TableRow>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        description="Connect third-party providers (Meta, AI, storage, OAuth) with encrypted credentials."
      >
        <Button variant="outline" asChild>
          <Link href="/admin/integrations/audit-log">
            <ScrollText className="mr-2 h-4 w-4" /> Audit log
          </Link>
        </Button>
        <Button variant="outline" onClick={() => openCreate()}>
          <Plus className="mr-2 h-4 w-4" /> Custom provider
        </Button>
      </PageHeader>

      <PageOverview feature="admin-integrations" />

      {groups.map((group) => (
        <section key={group.category} className="space-y-2">
          <h2 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            {group.category}
          </h2>
          <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Credentials</TableHead>
                  <TableHead>Test status</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableHead className="w-40 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.entries.flatMap(({ def: entryDef, rows }) =>
                  rows.length > 0
                    ? rows.map((row) => renderRow(entryDef, row))
                    : entryDef
                      ? [
                          <TableRow key={entryDef.provider}>
                            <TableCell>
                              <div className="flex items-center gap-2.5">
                                <BrandLogo
                                  brand={entryDef.provider}
                                  label={entryDef.label}
                                  size="sm"
                                />
                                <div className="font-medium">{entryDef.label}</div>
                              </div>
                              <div className="text-muted-foreground mt-1 font-mono text-xs">
                                {entryDef.provider}
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">—</TableCell>
                            <TableCell>
                              <span className="text-muted-foreground text-sm">Not configured</span>
                            </TableCell>
                            <TableCell className="text-muted-foreground">—</TableCell>
                            <TableCell className="text-muted-foreground">—</TableCell>
                            <TableCell className="text-right">
                              <Button variant="outline" size="sm" onClick={() => openCreate(entryDef)}>
                                Configure
                              </Button>
                            </TableCell>
                          </TableRow>,
                        ]
                      : []
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      ))}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{def?.label ?? (editing ? editing.label : "Custom provider")}</DialogTitle>
            <DialogDescription>
              Credentials are encrypted at rest. Secret fields left blank keep their stored value.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {callbackPath && <CallbackUrlCard url={`${appUrl}${callbackPath}`} />}
            {guide && <SetupGuideCard guide={guide} appUrl={appUrl} />}

            {isCustom && (
              <>
                <div className="space-y-2">
                  <Label>Provider slug</Label>
                  <Input
                    value={form.customProvider}
                    onChange={(e) => setForm((f) => ({ ...f, customProvider: e.target.value }))}
                    placeholder="e.g. my_provider"
                    disabled={!!editing}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Label</Label>
                  <Input
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="Display name"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Mode</Label>
                <Select
                  value={form.mode}
                  onValueChange={(v) => setForm((f) => ({ ...f, mode: v as "test" | "live" }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live</SelectItem>
                    <SelectItem value="test">Test</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              The platform reads the <strong>Live</strong> configuration. A Test configuration is
              stored separately and is not used at runtime.
            </p>

            {fields.length > 0 ? (
              <div className="space-y-3 rounded-md border p-3">
                <p className="text-sm font-medium">Credentials</p>
                {fields.map((f) => {
                  const isSet = editing?.set_keys.includes(f.key) ?? false
                  const value = form.credentials[f.key] ?? ""
                  const set = (v: string) =>
                    setForm((s) => ({ ...s, credentials: { ...s.credentials, [f.key]: v } }))
                  return (
                    <div key={f.key} className="space-y-2">
                      <Label htmlFor={`cred-${f.key}`}>
                        {f.label}
                        {f.required && <span className="text-destructive ml-0.5">*</span>}
                      </Label>
                      {f.secret ? (
                        <SecretInput
                          id={`cred-${f.key}`}
                          value={value}
                          onChange={set}
                          placeholder={isSet ? "•••••••••••• (unchanged)" : ""}
                        />
                      ) : (
                        <Input
                          id={`cred-${f.key}`}
                          value={value}
                          onChange={(e) => set(e.target.value)}
                          autoComplete="off"
                        />
                      )}
                      {f.hint && <p className="text-muted-foreground text-xs">{f.hint}</p>}
                    </div>
                  )
                })}
              </div>
            ) : (
              !isCustom && (
                <p className="text-muted-foreground rounded-md border p-3 text-sm">
                  No credentials required — this provider uses the server disk.
                </p>
              )
            )}

            <div className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Webhook secret</p>
                  <p className="text-muted-foreground text-xs">
                    {editing?.has_webhook_secret
                      ? "A secret is stored. Rotating replaces it with a fresh 64-character value."
                      : "No secret stored yet."}
                  </p>
                </div>
                {editing && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRotateTarget(editing)}
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Rotate secret
                  </Button>
                )}
              </div>
              <SecretInput
                value={form.webhook_secret}
                onChange={(v) => setForm((f) => ({ ...f, webhook_secret: v }))}
                placeholder={
                  editing?.has_webhook_secret ? "•••••••••••• (unchanged)" : "Optional — set your own"
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="int-enabled">Enabled</Label>
              <Switch
                id="int-enabled"
                checked={form.enabled}
                onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
              />
            </div>
            {formIsStorage && (
              <div className="flex items-center justify-between">
                <Label htmlFor="int-default">Use as the default storage backend</Label>
                <Switch
                  id="int-default"
                  checked={form.is_default}
                  disabled={!form.enabled}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, is_default: v }))}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={saving || (isCustom && (!form.customProvider.trim() || !form.label.trim()))}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!rotateTarget} onOpenChange={(v) => !v && setRotateTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate webhook secret?</AlertDialogTitle>
            <AlertDialogDescription>
              A new secret is generated for {rotateTarget?.label}. Anything still signing with the
              old secret will stop verifying. The rotation is recorded in the audit log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={rotate} disabled={rotating}>
              Rotate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete integration?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.label} and its stored credentials will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
