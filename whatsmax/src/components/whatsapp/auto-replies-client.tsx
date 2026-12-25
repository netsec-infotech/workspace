"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Pencil, Trash2, Bot } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { MediaUpload } from "@/components/automation/media-upload"
import { TimezonePicker } from "@/components/ui/timezone-picker"

/**
 * Auto-reply rules — port of Pages/Whatsapp/AutoReplies/Index.jsx: response
 * kinds text / template / media, inline enable toggle (partial PUT), priority
 * badge, delete confirm. Adds the schedule editor the engine needs for the
 * away / out-of-hours triggers (schedule_json).
 */

type Payload = Record<string, unknown>

interface Schedule {
  days: number[]
  start: string
  end: string
  timezone: string
}

interface AutoReply {
  id: number
  trigger_type: string
  match_mode: string
  keywords: string[]
  schedule_json: Record<string, unknown> | null
  response_kind: string
  payload_json: Payload
  enabled: boolean
  priority: number
}

interface FormState {
  trigger_type: string
  match_mode: string
  keywords: string
  response_kind: string
  payload_json: Payload
  schedule: Schedule
  enabled: boolean
  priority: number
}

const TRIGGER_LABELS: Record<string, string> = {
  keyword: "Keyword",
  welcome: "Welcome (first message)",
  away: "Away",
  out_of_hours: "Out of hours",
}
const MATCH_LABELS: Record<string, string> = {
  exact: "Exact match",
  contains: "Contains",
  regex: "Regex",
}
const KIND_LABELS: Record<string, string> = {
  text: "Text",
  template: "Template",
  media: "Media",
  flow: "Flow",
}
const MEDIA_TYPES = ["image", "video", "document"] as const
const DAYS: { iso: number; label: string }[] = [
  { iso: 1, label: "Mon" },
  { iso: 2, label: "Tue" },
  { iso: 3, label: "Wed" },
  { iso: 4, label: "Thu" },
  { iso: 5, label: "Fri" },
  { iso: 6, label: "Sat" },
  { iso: 7, label: "Sun" },
]

const isScheduled = (trigger: string) => trigger === "away" || trigger === "out_of_hours"
const str = (v: unknown) => (typeof v === "string" ? v : "")

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

function toSchedule(raw: Record<string, unknown> | null): Schedule {
  const days = Array.isArray(raw?.days)
    ? (raw!.days as unknown[]).map(Number).filter((d) => d >= 1 && d <= 7)
    : [1, 2, 3, 4, 5]
  return {
    days,
    start: str(raw?.start) || "09:00",
    end: str(raw?.end) || "18:00",
    timezone: str(raw?.timezone) || browserTimezone(),
  }
}

function emptyForm(): FormState {
  return {
    trigger_type: "keyword",
    match_mode: "contains",
    keywords: "",
    response_kind: "text",
    payload_json: { text: "" },
    schedule: toSchedule(null),
    enabled: true,
    priority: 0,
  }
}

function regexError(pattern: string): string | null {
  if (!pattern) return "Empty pattern"
  try {
    new RegExp(pattern, "i")
    return null
  } catch (e) {
    return (e as Error).message
  }
}

export function AutoRepliesClient({
  replies,
  templates = [],
}: {
  replies: AutoReply[]
  templates?: { name: string; language: string }[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AutoReply | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [deleteTarget, setDeleteTarget] = useState<AutoReply | null>(null)
  const [toggling, setToggling] = useState<number | null>(null)

  const setPayload = (patch: Payload) =>
    setForm((f) => ({ ...f, payload_json: { ...f.payload_json, ...patch } }))

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setErrors({})
    setOpen(true)
  }
  function openEdit(r: AutoReply) {
    setEditing(r)
    setForm({
      trigger_type: r.trigger_type,
      match_mode: r.match_mode,
      keywords: r.keywords.join(", "),
      response_kind: r.response_kind,
      // The stored payload is edited in place — never rebuilt from scratch — so
      // template components / media ids survive an edit.
      payload_json: { ...r.payload_json },
      schedule: toSchedule(r.schedule_json),
      enabled: r.enabled,
      priority: r.priority,
    })
    setErrors({})
    setOpen(true)
  }

  const keywords = form.keywords
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
  const badRegex =
    form.trigger_type === "keyword" && form.match_mode === "regex"
      ? keywords.map((k) => ({ k, err: regexError(k) })).find((x) => x.err)
      : undefined

  const p = form.payload_json
  const contentValid =
    form.response_kind === "text"
      ? str(p.text).trim() !== ""
      : form.response_kind === "template"
        ? str(p.template_name).trim() !== ""
        : form.response_kind === "media"
          ? str(p.media_id).trim() !== "" || str(p.link).trim() !== ""
          : true
  const canSave =
    contentValid &&
    !badRegex &&
    (form.trigger_type !== "keyword" || keywords.length > 0) &&
    (!isScheduled(form.trigger_type) || form.schedule.days.length > 0)

  async function save() {
    setSaving(true)
    setErrors({})
    const payloadJson: Payload = { ...form.payload_json }
    if (form.response_kind === "template" && !str(payloadJson.language)) payloadJson.language = "en"
    if (form.response_kind === "media" && !str(payloadJson.media_type)) payloadJson.media_type = "image"

    const body = {
      trigger_type: form.trigger_type,
      match_mode: form.match_mode,
      keywords: form.trigger_type === "keyword" ? keywords : [],
      schedule_json: isScheduled(form.trigger_type) ? form.schedule : null,
      response_kind: form.response_kind,
      payload_json: payloadJson,
      enabled: form.enabled,
      priority: Number(form.priority) || 0,
    }
    const url = editing
      ? `/api/app/whatsapp/auto-replies/${editing.id}`
      : "/api/app/whatsapp/auto-replies"
    try {
      const res = await fetch(url, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setErrors(data?.errors ?? {})
        const first = Object.values((data?.errors ?? {}) as Record<string, string[]>)[0]?.[0]
        toast.error(first || data?.message || "Could not save auto-reply.")
        return
      }
      toast.success(editing ? "Auto-reply rule updated." : "Auto-reply rule created.")
      setOpen(false)
      router.refresh()
    } catch {
      toast.error("Could not save auto-reply.")
    } finally {
      setSaving(false)
    }
  }

  /** Inline toggle — partial PUT carrying only `enabled`. */
  async function toggle(r: AutoReply) {
    setToggling(r.id)
    try {
      const res = await fetch(`/api/app/whatsapp/auto-replies/${r.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !r.enabled }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data?.message || "Could not update the rule.")
        return
      }
      router.refresh()
    } finally {
      setToggling(null)
    }
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/whatsapp/auto-replies/${deleteTarget.id}`, { method: "DELETE" })
    setDeleteTarget(null)
    if (res.ok) {
      toast.success("Auto-reply rule deleted.")
      router.refresh()
    } else {
      const data = await res.json().catch(() => ({}))
      toast.error(data?.message || "Could not delete the rule.")
    }
  }

  function summary(r: AutoReply): string {
    const pj = r.payload_json
    if (r.response_kind === "template") {
      return `Template: ${str(pj.template_name) || "—"} (${str(pj.language) || "en"})`
    }
    if (r.response_kind === "media") {
      const caption = str(pj.caption)
      return `${str(pj.media_type) || "image"}${caption ? ` — ${caption}` : ""}`
    }
    return str(pj.text)
  }

  function scheduleSummary(r: AutoReply): string | null {
    if (!isScheduled(r.trigger_type)) return null
    if (!r.schedule_json) return "No business hours set — this rule never fires"
    const s = toSchedule(r.schedule_json)
    const days = DAYS.filter((d) => s.days.includes(d.iso)).map((d) => d.label).join(", ")
    return `Replies outside ${days || "—"} ${s.start}–${s.end} (${s.timezone})`
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Auto-replies" description="Automatically respond to keywords, greetings and away messages.">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add rule
        </Button>
      </PageHeader>

      <PageOverview feature="auto-replies" />

      {replies.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="No auto-replies"
          description="Set up instant responses to common messages."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Add rule
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <p className="text-muted-foreground text-xs">
            Rules are evaluated top to bottom (lowest priority number first); the first match replies.
          </p>
          {replies.map((r) => (
            <div key={r.id} className="bg-card shadow-soft flex items-center gap-4 rounded-xl border p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={r.trigger_type === "keyword" ? "default" : "secondary"}>
                    {TRIGGER_LABELS[r.trigger_type] ?? r.trigger_type}
                  </Badge>
                  {r.keywords.length > 0 && (
                    <span className="text-sm">
                      <strong>
                        {r.keywords.slice(0, 3).join(", ")}
                        {r.keywords.length > 3 ? "…" : ""}
                      </strong>
                      <span className="text-muted-foreground ml-1">
                        ({MATCH_LABELS[r.match_mode] ?? r.match_mode})
                      </span>
                    </span>
                  )}
                  <Badge variant="outline">→ {KIND_LABELS[r.response_kind] ?? r.response_kind}</Badge>
                  <span className="text-muted-foreground text-[11px]">Priority {r.priority}</span>
                </div>
                {summary(r) && (
                  <p className="text-muted-foreground mt-1 truncate text-xs">{summary(r)}</p>
                )}
                {scheduleSummary(r) && (
                  <p className="text-muted-foreground mt-0.5 text-xs">{scheduleSummary(r)}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Switch
                  checked={r.enabled}
                  disabled={toggling === r.id}
                  onCheckedChange={() => toggle(r)}
                  aria-label={r.enabled ? "Disable rule" : "Enable rule"}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => openEdit(r)}
                  aria-label="Edit rule"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setDeleteTarget(r)}
                  aria-label="Delete rule"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit rule" : "New rule"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Trigger type</Label>
              <Select value={form.trigger_type} onValueChange={(v) => setForm({ ...form, trigger_type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TRIGGER_LABELS).map(([v, label]) => (
                    <SelectItem key={v} value={v}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.trigger_type === "keyword" && (
              <>
                <div className="space-y-2">
                  <Label>Keywords (comma-separated)</Label>
                  <Input
                    value={form.keywords}
                    onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                    placeholder="hi, hello, price"
                  />
                  {badRegex && (
                    <p className="text-destructive text-xs">
                      Invalid regular expression pattern: {badRegex.k}
                    </p>
                  )}
                  {errors.keywords?.[0] && <p className="text-destructive text-xs">{errors.keywords[0]}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Match mode</Label>
                  <Select value={form.match_mode} onValueChange={(v) => setForm({ ...form, match_mode: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(MATCH_LABELS).map(([v, label]) => (
                        <SelectItem key={v} value={v}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {isScheduled(form.trigger_type) && (
              <div className="space-y-2 rounded-lg border p-3">
                <Label>Business hours</Label>
                <p className="text-muted-foreground text-xs">
                  The reply is sent when a message arrives outside these hours.
                </p>
                <div className="flex flex-wrap gap-1">
                  {DAYS.map((d) => {
                    const on = form.schedule.days.includes(d.iso)
                    return (
                      <Button
                        key={d.iso}
                        type="button"
                        size="sm"
                        variant={on ? "default" : "outline"}
                        className="h-7 px-2 text-xs"
                        aria-pressed={on}
                        onClick={() =>
                          setForm({
                            ...form,
                            schedule: {
                              ...form.schedule,
                              days: on
                                ? form.schedule.days.filter((x) => x !== d.iso)
                                : [...form.schedule.days, d.iso].sort((a, b) => a - b),
                            },
                          })
                        }
                      >
                        {d.label}
                      </Button>
                    )
                  })}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Opens</Label>
                    <Input
                      type="time"
                      value={form.schedule.start}
                      onChange={(e) =>
                        setForm({ ...form, schedule: { ...form.schedule, start: e.target.value } })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Closes</Label>
                    <Input
                      type="time"
                      value={form.schedule.end}
                      onChange={(e) =>
                        setForm({ ...form, schedule: { ...form.schedule, end: e.target.value } })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Timezone</Label>
                  <TimezonePicker
                    value={form.schedule.timezone}
                    onChange={(tz) => setForm({ ...form, schedule: { ...form.schedule, timezone: tz } })}
                  />
                </div>
                {errors.schedule_json?.[0] && (
                  <p className="text-destructive text-xs">{errors.schedule_json[0]}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Response type</Label>
              <Select
                value={form.response_kind}
                onValueChange={(v) => setForm({ ...form, response_kind: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="template">Template</SelectItem>
                  <SelectItem value="media">Media</SelectItem>
                  {form.response_kind === "flow" && <SelectItem value="flow">Flow</SelectItem>}
                </SelectContent>
              </Select>
            </div>

            {form.response_kind === "text" && (
              <div className="space-y-2">
                <Label>Reply text</Label>
                <Textarea
                  value={str(p.text)}
                  onChange={(e) => setPayload({ text: e.target.value })}
                  className="min-h-[80px]"
                  maxLength={4096}
                  placeholder="Thanks for your message! We will get back to you shortly."
                />
              </div>
            )}

            {form.response_kind === "template" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>Template name</Label>
                  <Input
                    list="auto-reply-templates"
                    value={str(p.template_name)}
                    onChange={(e) => {
                      const name = e.target.value
                      const match = templates.find((t) => t.name === name)
                      setPayload(match ? { template_name: name, language: match.language } : { template_name: name })
                    }}
                    placeholder="order_update"
                  />
                  <datalist id="auto-reply-templates">
                    {templates.map((t) => (
                      <option key={`${t.name}-${t.language}`} value={t.name}>
                        {t.language}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div className="space-y-2">
                  <Label>Language code</Label>
                  <Input
                    value={str(p.language) || "en"}
                    onChange={(e) => setPayload({ language: e.target.value })}
                    placeholder="en"
                  />
                </div>
              </div>
            )}

            {form.response_kind === "media" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>Media type</Label>
                  <Select
                    value={str(p.media_type) || "image"}
                    onValueChange={(v) => setPayload({ media_type: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEDIA_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="capitalize">
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Media ID</Label>
                  <Input
                    value={str(p.media_id)}
                    onChange={(e) => setPayload({ media_id: e.target.value })}
                    placeholder="Meta media id"
                  />
                </div>
                <div className="space-y-2">
                  <Label>…or a public file URL</Label>
                  <MediaUpload value={str(p.link)} onChange={(url) => setPayload({ link: url })} />
                </div>
                <div className="space-y-2">
                  <Label>Caption</Label>
                  <Input value={str(p.caption)} onChange={(e) => setPayload({ caption: e.target.value })} />
                </div>
              </div>
            )}

            {form.response_kind === "flow" && (
              <p className="text-muted-foreground text-xs">
                Flow responses are configured through the API; the stored payload is kept as is.
              </p>
            )}

            <div className="space-y-2">
              <Label>Priority (lower runs first)</Label>
              <Input
                type="number"
                min={0}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: Math.max(0, parseInt(e.target.value, 10) || 0) })}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>Enabled</Label>
              <Switch checked={form.enabled} onCheckedChange={(v) => setForm({ ...form, enabled: v })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!canSave || saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this rule?</AlertDialogTitle>
            <AlertDialogDescription>
              The auto-reply rule will be permanently removed. This cannot be undone.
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
