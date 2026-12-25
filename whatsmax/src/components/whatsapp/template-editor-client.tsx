"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowLeft,
  Plus,
  Trash2,
  Info,
  Upload,
  Image as ImageIcon,
  FileVideo,
  FileText,
  ChevronUp,
  ChevronDown,
  Phone,
  Link as LinkIcon,
  MessageSquare,
  X,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  TemplatePreview,
  extractPlaceholders,
  type TemplatePreviewComponent,
} from "@/components/whatsapp/template-preview"

/**
 * Template editor (create + edit) — port of Pages/Whatsapp/Templates/Editor.jsx.
 * Name + language are immutable on Meta, so they are locked when editing.
 */

// ── Constants ────────────────────────────────────────────────────────────────

const LANGUAGES: [string, string][] = [
  ["en", "English"],
  ["en_US", "English (US)"],
  ["en_GB", "English (UK)"],
  ["bn", "Bengali"],
  ["ar", "Arabic"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["hi", "Hindi"],
  ["id", "Indonesian"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["ms", "Malay"],
  ["nl", "Dutch"],
  ["pt_BR", "Portuguese (Brazil)"],
  ["pt_PT", "Portuguese (Portugal)"],
  ["ru", "Russian"],
  ["th", "Thai"],
  ["tr", "Turkish"],
  ["ur", "Urdu"],
  ["vi", "Vietnamese"],
  ["zh_CN", "Chinese (Simplified)"],
]

const HEADER_FORMATS = ["TEXT", "IMAGE", "VIDEO", "DOCUMENT"] as const
type HeaderFormat = (typeof HEADER_FORMATS)[number]

const CATEGORIES: [string, string][] = [
  ["MARKETING", "Marketing"],
  ["UTILITY", "Utility"],
  ["AUTHENTICATION", "Authentication"],
]

type ButtonType = "QUICK_REPLY" | "URL" | "PHONE_NUMBER"
const BTN_LIMITS: Record<ButtonType, number> = { QUICK_REPLY: 3, URL: 2, PHONE_NUMBER: 1 }
const BTN_TOTAL_MAX = 10
const BTN_LABELS: Record<ButtonType, string> = {
  QUICK_REPLY: "Quick reply",
  URL: "Visit website",
  PHONE_NUMBER: "Call phone",
}
const BTN_ICONS: Record<ButtonType, React.ReactNode> = {
  QUICK_REPLY: <MessageSquare className="h-3 w-3" />,
  URL: <LinkIcon className="h-3 w-3" />,
  PHONE_NUMBER: <Phone className="h-3 w-3" />,
}
const BTN_CHIP: Record<ButtonType, string> = {
  QUICK_REPLY: "bg-green-500/15 text-green-700 dark:text-green-300",
  URL: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  PHONE_NUMBER: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
}

// ── Types ────────────────────────────────────────────────────────────────────

interface TplButton {
  type: ButtonType
  text: string
  url?: string | null
  phone_number?: string | null
  example?: string[] | null
}

interface EditorExample {
  header_text?: unknown
  header_handle?: string[]
  body_text?: unknown
  /** Editor-only helpers, stripped before submit. */
  _map?: Record<string, string>
  _filename?: string
  _preview?: string
}

interface EditorComponent {
  type: "HEADER" | "BODY" | "FOOTER" | "BUTTONS"
  format?: HeaderFormat | null
  text?: string | null
  example?: EditorExample | null
  buttons?: TplButton[] | null
}

export interface EditorTemplate {
  id: number
  name: string
  language: string
  category: string
  status: string
  rejection_reason?: string | null
  phone_number_id?: string | null
  components: EditorComponent[]
}

export interface EditorPhoneNumber {
  phone_number_id: string
  display_phone: string | null
  verified_name: string | null
  waba_id: string | null
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const emptyHeader = (): EditorComponent => ({ type: "HEADER", format: "TEXT", text: "", example: {} })
const emptyBody = (): EditorComponent => ({ type: "BODY", text: "", example: {} })
const emptyFooter = (): EditorComponent => ({ type: "FOOTER", text: "" })
const emptyButtons = (): EditorComponent => ({ type: "BUTTONS", buttons: [] })

function positional(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const row = Array.isArray(raw[0]) ? (raw[0] as unknown[]) : raw
  return row.map((v) => (v === null || v === undefined ? "" : String(v)))
}

/**
 * Rebuild the editor-only placeholder→example map from the positional example
 * arrays stored on a saved template, so the inputs are pre-filled when editing.
 */
function hydrateComponents(components: EditorComponent[]): EditorComponent[] {
  return components.map((comp) => {
    const type = String(comp.type ?? "").toUpperCase() as EditorComponent["type"]
    const base = { ...comp, type }
    if (type === "BODY" || (type === "HEADER" && (comp.format ?? "TEXT") === "TEXT")) {
      const phs = extractPlaceholders(comp.text ?? "")
      const row = positional(type === "BODY" ? comp.example?.body_text : comp.example?.header_text)
      const map: Record<string, string> = {}
      phs.forEach((ph, i) => {
        map[ph] = row[i] ?? ""
      })
      return { ...base, example: { ...(comp.example ?? {}), _map: map } }
    }
    if (type === "BUTTONS") {
      return { ...base, buttons: (comp.buttons ?? []).map((b) => ({ ...b, text: b.text ?? "" })) }
    }
    return base
  })
}

/** Strip editor-only fields and pack examples into the positional arrays Meta wants. */
function cleanComponents(components: EditorComponent[]): Record<string, unknown>[] {
  return components.map((comp) => {
    if (comp.type === "BUTTONS") {
      return {
        type: "BUTTONS",
        buttons: (comp.buttons ?? []).map((b) => {
          const out: Record<string, unknown> = { type: b.type, text: b.text.trim() }
          if (b.type === "URL") {
            out.url = (b.url ?? "").trim()
            const example = (b.example ?? []).map((e) => e.trim()).filter(Boolean)
            if (extractPlaceholders(b.url ?? "").length > 0 && example.length) out.example = example
          }
          if (b.type === "PHONE_NUMBER") out.phone_number = (b.phone_number ?? "").trim()
          return out
        }),
      }
    }
    if (comp.type === "HEADER") {
      const format = comp.format ?? "TEXT"
      if (format === "TEXT") {
        const phs = extractPlaceholders(comp.text ?? "")
        const map = comp.example?._map ?? {}
        const out: Record<string, unknown> = { type: "HEADER", format, text: comp.text ?? "" }
        if (phs.length) out.example = { header_text: phs.map((p) => map[p] ?? "") }
        return out
      }
      const handles = comp.example?.header_handle ?? []
      return { type: "HEADER", format, ...(handles.length ? { example: { header_handle: handles } } : {}) }
    }
    if (comp.type === "BODY") {
      const phs = extractPlaceholders(comp.text ?? "")
      const map = comp.example?._map ?? {}
      const out: Record<string, unknown> = { type: "BODY", text: comp.text ?? "" }
      if (phs.length) out.example = { body_text: [phs.map((p) => map[p] ?? "")] }
      return out
    }
    return { type: "FOOTER", text: comp.text ?? "" }
  })
}

/** Client-side checks for what Meta would otherwise reject after a round-trip. */
function validate(name: string, components: EditorComponent[]): string | null {
  if (!name.trim()) return "Template name is required."
  const body = components.find((c) => c.type === "BODY")
  if (!body?.text?.trim()) return "The body text is required."
  const bodyMap = body.example?._map ?? {}
  if (extractPlaceholders(body.text).some((p) => !(bodyMap[p] ?? "").trim())) {
    return "Add an example value for every body placeholder."
  }
  const header = components.find((c) => c.type === "HEADER")
  if (header) {
    const format = header.format ?? "TEXT"
    if (format === "TEXT") {
      if (!header.text?.trim()) return "Add the header text or remove the header."
      const map = header.example?._map ?? {}
      if (extractPlaceholders(header.text).some((p) => !(map[p] ?? "").trim())) {
        return "Add an example value for the header placeholder."
      }
    } else if (!(header.example?.header_handle ?? []).length) {
      return `Upload a sample ${format.toLowerCase()} for the header.`
    }
  }
  const footer = components.find((c) => c.type === "FOOTER")
  if (footer && !footer.text?.trim()) return "Add the footer text or remove the footer."
  for (const b of components.find((c) => c.type === "BUTTONS")?.buttons ?? []) {
    if (!b.text.trim()) return "Every button needs a label."
    if (b.type === "URL") {
      if (!(b.url ?? "").trim()) return "Every URL button needs a URL."
      if (extractPlaceholders(b.url ?? "").length > 0 && !(b.example?.[0] ?? "").trim()) {
        return "Add an example URL for the dynamic URL button."
      }
    }
    if (b.type === "PHONE_NUMBER" && !(b.phone_number ?? "").trim()) {
      return "Every call button needs a phone number."
    }
  }
  return null
}

// ── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({
  title,
  onRemove,
  children,
}: {
  title: string
  onRemove?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">{title}</span>
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onRemove}
            aria-label={`Remove ${title.toLowerCase()}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}

function ExampleInputs({
  label,
  placeholders,
  values,
  onChange,
}: {
  label: string
  placeholders: string[]
  values: Record<string, string>
  onChange: (token: string, value: string) => void
}) {
  if (placeholders.length === 0) return null
  return (
    <div className="mt-2 space-y-2">
      <p className="text-muted-foreground text-xs font-medium">Example values for {label}</p>
      {placeholders.map((n) => (
        <div key={n} className="flex items-center gap-2">
          <span className="text-muted-foreground w-10 shrink-0 font-mono text-xs">{`{{${n}}}`}</span>
          <Input
            value={values[n] ?? ""}
            onChange={(e) => onChange(n, e.target.value)}
            placeholder={`Example for {{${n}}}`}
            className="h-8"
          />
        </div>
      ))}
    </div>
  )
}

function HeaderBlock({
  comp,
  phoneNumberId,
  onChange,
  onRemove,
}: {
  comp: EditorComponent
  phoneNumberId: string
  onChange: (c: EditorComponent) => void
  onRemove: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState("")

  const format: HeaderFormat = comp.format ?? "TEXT"
  const phs = extractPlaceholders(comp.text ?? "")
  const map = comp.example?._map ?? {}

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError("")
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      if (phoneNumberId) form.append("phone_number_id", phoneNumberId)
      const res = await fetch("/api/app/whatsapp/templates/upload-media", { method: "POST", body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.handle) {
        setUploadError(data?.message || data?.error || "Upload failed.")
        return
      }
      onChange({
        ...comp,
        format: (data.format as HeaderFormat) ?? format,
        example: {
          header_handle: [String(data.handle)],
          _filename: file.name,
          _preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        },
      })
    } catch {
      setUploadError("Upload failed.")
    } finally {
      setUploading(false)
      e.target.value = ""
    }
  }

  const hasHandle = (comp.example?.header_handle ?? []).length > 0

  return (
    <SectionCard title="Header" onRemove={onRemove}>
      <div className="flex flex-wrap gap-1">
        {HEADER_FORMATS.map((f) => (
          <Button
            key={f}
            type="button"
            size="sm"
            variant={format === f ? "default" : "outline"}
            className="h-7 gap-1 rounded-full px-3 text-xs"
            aria-pressed={format === f}
            onClick={() => format !== f && onChange({ ...comp, format: f, text: "", example: {} })}
          >
            {f === "IMAGE" && <ImageIcon className="h-3 w-3" />}
            {f === "VIDEO" && <FileVideo className="h-3 w-3" />}
            {f === "DOCUMENT" && <FileText className="h-3 w-3" />}
            {f.charAt(0) + f.slice(1).toLowerCase()}
          </Button>
        ))}
      </div>

      {format === "TEXT" ? (
        <>
          <Input
            value={comp.text ?? ""}
            onChange={(e) => onChange({ ...comp, text: e.target.value })}
            placeholder="Header text (one optional {{1}})"
            maxLength={60}
          />
          <ExampleInputs
            label="header"
            placeholders={phs}
            values={map}
            onChange={(n, v) => onChange({ ...comp, example: { ...(comp.example ?? {}), _map: { ...map, [n]: v } } })}
          />
        </>
      ) : (
        <div className="space-y-2">
          {hasHandle ? (
            <div className="bg-muted/40 flex items-center gap-3 rounded-lg border px-3 py-2">
              {format === "IMAGE" && comp.example?._preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={comp.example._preview} alt="" className="h-12 w-12 rounded object-cover" />
              ) : (
                <div className="bg-muted text-muted-foreground flex h-10 w-10 items-center justify-center rounded">
                  {format === "VIDEO" ? (
                    <FileVideo className="h-5 w-5" />
                  ) : format === "IMAGE" ? (
                    <ImageIcon className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </div>
              )}
              <span className="text-muted-foreground flex-1 truncate text-sm">
                {comp.example?._filename ?? "Sample file uploaded"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => onChange({ ...comp, example: {} })}
                aria-label="Remove file"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="w-full border-dashed"
              >
                {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                {uploading
                  ? "Uploading…"
                  : format === "IMAGE"
                    ? "Upload sample image (JPEG / PNG)"
                    : format === "VIDEO"
                      ? "Upload sample video (MP4)"
                      : "Upload sample document (PDF)"}
              </Button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept={
                  format === "IMAGE" ? "image/jpeg,image/png" : format === "VIDEO" ? "video/mp4" : "application/pdf"
                }
                onChange={handleFile}
              />
              <p className="text-muted-foreground text-xs">
                Meta reviews the template with this sample; the real file is chosen when you send.
              </p>
            </>
          )}
          {uploadError && <p className="text-destructive text-xs">{uploadError}</p>}
        </div>
      )}
    </SectionCard>
  )
}

function BodyBlock({ comp, onChange }: { comp: EditorComponent; onChange: (c: EditorComponent) => void }) {
  const phs = extractPlaceholders(comp.text ?? "")
  const map = comp.example?._map ?? {}
  return (
    <SectionCard title="Body">
      <Textarea
        value={comp.text ?? ""}
        onChange={(e) => onChange({ ...comp, text: e.target.value })}
        rows={4}
        maxLength={1024}
        placeholder="Hello {{1}}, your order {{2}} is confirmed."
        className="min-h-[100px]"
      />
      {phs.length > 0 && (
        <div className="flex items-start gap-1.5 rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Meta requires an example value for every placeholder.
        </div>
      )}
      <ExampleInputs
        label="body"
        placeholders={phs}
        values={map}
        onChange={(n, v) => onChange({ ...comp, example: { ...(comp.example ?? {}), _map: { ...map, [n]: v } } })}
      />
    </SectionCard>
  )
}

function ButtonsBlock({
  comp,
  onChange,
  onRemove,
}: {
  comp: EditorComponent
  onChange: (c: EditorComponent) => void
  onRemove: () => void
}) {
  const buttons = comp.buttons ?? []
  const counts = buttons.reduce<Record<string, number>>((acc, b) => {
    acc[b.type] = (acc[b.type] ?? 0) + 1
    return acc
  }, {})
  const canAdd = (t: ButtonType) => buttons.length < BTN_TOTAL_MAX && (counts[t] ?? 0) < BTN_LIMITS[t]
  const update = (idx: number, patch: Partial<TplButton>) =>
    onChange({ ...comp, buttons: buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b)) })
  const move = (idx: number, dir: number) => {
    const target = idx + dir
    if (target < 0 || target >= buttons.length) return
    const next = [...buttons]
    ;[next[idx], next[target]] = [next[target], next[idx]]
    onChange({ ...comp, buttons: next })
  }

  return (
    <SectionCard title="Buttons" onRemove={onRemove}>
      <div className="space-y-2">
        {buttons.map((btn, idx) => {
          const urlPhs = btn.type === "URL" ? extractPlaceholders(btn.url ?? "") : []
          return (
            <div key={idx} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <span
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BTN_CHIP[btn.type]}`}
                >
                  {BTN_ICONS[btn.type]} {BTN_LABELS[btn.type]}
                </span>
                <div className="ml-auto flex gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    aria-label="Move up"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === buttons.length - 1}
                    onClick={() => move(idx, 1)}
                    aria-label="Move down"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onChange({ ...comp, buttons: buttons.filter((_, i) => i !== idx) })}
                    aria-label="Remove button"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  Button label <span className="text-destructive">*</span>{" "}
                  <span className="text-muted-foreground font-normal">(max 25 characters)</span>
                </Label>
                <Input
                  value={btn.text}
                  onChange={(e) => update(idx, { text: e.target.value })}
                  maxLength={25}
                  placeholder="e.g. Track order"
                  className="h-8"
                />
              </div>

              {btn.type === "URL" && (
                <>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      URL <span className="text-destructive">*</span>{" "}
                      <span className="text-muted-foreground font-normal">{"(end with {{1}} for a dynamic URL)"}</span>
                    </Label>
                    <Input
                      value={btn.url ?? ""}
                      onChange={(e) => update(idx, { url: e.target.value })}
                      placeholder="https://example.com/order/{{1}}"
                      className="h-8 font-mono"
                    />
                  </div>
                  {urlPhs.length > 0 && (
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {"Example URL for {{1}}"} <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        value={btn.example?.[0] ?? ""}
                        onChange={(e) => update(idx, { example: [e.target.value] })}
                        placeholder="https://example.com/order/12345"
                        className="h-8"
                      />
                    </div>
                  )}
                </>
              )}

              {btn.type === "PHONE_NUMBER" && (
                <div className="space-y-1">
                  <Label className="text-xs">
                    Phone number <span className="text-destructive">*</span>{" "}
                    <span className="text-muted-foreground font-normal">(with country code)</span>
                  </Label>
                  <Input
                    value={btn.phone_number ?? ""}
                    onChange={(e) => update(idx, { phone_number: e.target.value })}
                    placeholder="+15551234567"
                    maxLength={20}
                    className="h-8 font-mono"
                  />
                </div>
              )}
            </div>
          )
        })}

        <div className="flex flex-wrap gap-2 pt-1">
          {(Object.keys(BTN_LABELS) as ButtonType[]).map((t) => (
            <Button
              key={t}
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-dashed text-xs"
              disabled={!canAdd(t)}
              onClick={() => onChange({ ...comp, buttons: [...buttons, { type: t, text: "" }] })}
            >
              <Plus className="h-3 w-3" /> {BTN_LABELS[t]}
              <span className="text-muted-foreground">
                ({counts[t] ?? 0}/{BTN_LIMITS[t]})
              </span>
            </Button>
          ))}
        </div>
        <p className="text-muted-foreground text-right text-xs">
          {buttons.length} of {BTN_TOTAL_MAX} buttons used
        </p>
      </div>
    </SectionCard>
  )
}

// ── Main editor ──────────────────────────────────────────────────────────────

export function TemplateEditorClient({
  template,
  phoneNumbers,
}: {
  template: EditorTemplate | null
  phoneNumbers: EditorPhoneNumber[]
}) {
  const router = useRouter()
  const isEdit = Boolean(template?.id)

  const [name, setName] = useState(template?.name ?? "")
  const [language, setLanguage] = useState(template?.language ?? "en")
  const [category, setCategory] = useState(template?.category ?? "MARKETING")
  const [phoneNumberId, setPhoneNumberId] = useState(
    template?.phone_number_id ?? phoneNumbers[0]?.phone_number_id ?? ""
  )
  const [components, setComponents] = useState<EditorComponent[]>(() =>
    template?.components?.length ? hydrateComponents(template.components) : [emptyBody()]
  )
  const [processing, setProcessing] = useState(false)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [generalError, setGeneralError] = useState("")

  const hasType = (type: EditorComponent["type"]) => components.some((c) => c.type === type)

  function addComponent(type: "HEADER" | "FOOTER" | "BUTTONS") {
    if (hasType(type)) return
    setComponents((prev) => {
      // HEADER goes first, FOOTER sits right before BUTTONS.
      if (type === "HEADER") return [emptyHeader(), ...prev]
      if (type === "FOOTER") {
        const btnIdx = prev.findIndex((c) => c.type === "BUTTONS")
        return btnIdx >= 0 ? [...prev.slice(0, btnIdx), emptyFooter(), ...prev.slice(btnIdx)] : [...prev, emptyFooter()]
      }
      return [...prev, emptyButtons()]
    })
  }
  const updateComp = (idx: number, updated: EditorComponent) =>
    setComponents((prev) => prev.map((c, i) => (i === idx ? updated : c)))
  const removeComp = (idx: number) => setComponents((prev) => prev.filter((_, i) => i !== idx))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setGeneralError("")

    const problem = validate(name, components)
    if (problem) {
      setGeneralError(problem)
      return
    }

    // An empty BUTTONS block is dropped rather than sent.
    const cleaned = cleanComponents(components).filter(
      (c) => c.type !== "BUTTONS" || (c.buttons as unknown[]).length > 0
    )

    setProcessing(true)
    try {
      const res = await fetch(
        isEdit ? `/api/app/whatsapp/templates/${template!.id}` : "/api/app/whatsapp/templates",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            language,
            category,
            phone_number_id: phoneNumberId || undefined,
            components: cleaned,
          }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 422 && data?.errors) setErrors(data.errors)
        setGeneralError(data?.message || "An unexpected error occurred.")
        return
      }
      // Saved locally but rejected by Meta → surfaced as a warning, like Laravel's flash error.
      if (data?.warning) toast.warning(data.warning, { duration: 10_000 })
      else toast.success(isEdit ? "Template updated and resubmitted to Meta." : "Template submitted to Meta for approval.")
      router.push("/app/whatsapp/templates")
      router.refresh()
    } catch {
      setGeneralError("An unexpected error occurred.")
    } finally {
      setProcessing(false)
    }
  }

  const addable = (["HEADER", "FOOTER", "BUTTONS"] as const).filter((t) => !hasType(t))
  const languageKnown = LANGUAGES.some(([v]) => v === language)
  const fieldError = (key: string) =>
    Object.entries(errors).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1]?.[0]

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/app/whatsapp/templates" aria-label="Back to templates">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <h2 className="text-xl font-semibold">{isEdit ? "Edit template" : "New template"}</h2>
      </div>

      {isEdit && template?.status === "REJECTED" && template.rejection_reason && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <strong>Rejected by Meta:</strong> {template.rejection_reason}
        </div>
      )}
      {generalError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {generalError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <form onSubmit={submit} className="min-w-0 space-y-5">
          {/* Basic info */}
          <div className="bg-card space-y-4 rounded-xl border p-5">
            <h3 className="font-medium">Basic info</h3>

            {phoneNumbers.length > 0 && (
              <div className="space-y-2">
                <Label>
                  WhatsApp number <span className="text-destructive">*</span>
                </Label>
                <Select value={phoneNumberId} onValueChange={setPhoneNumberId} disabled={isEdit}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a number" />
                  </SelectTrigger>
                  <SelectContent>
                    {phoneNumbers.map((p) => (
                      <SelectItem key={p.phone_number_id} value={p.phone_number_id}>
                        {p.verified_name
                          ? `${p.verified_name} (${p.display_phone ?? p.phone_number_id})`
                          : (p.display_phone ?? p.phone_number_id)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-muted-foreground text-xs">
                  {isEdit
                    ? "A template belongs to the WhatsApp Business Account it was created in."
                    : "The template is created in the WhatsApp Business Account that owns this number."}
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>
                  Template name <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
                  placeholder="order_confirmation"
                  maxLength={128}
                  disabled={isEdit}
                  className="font-mono"
                />
                <p className="text-muted-foreground text-xs">
                  {isEdit
                    ? "The name cannot be changed once submitted to Meta."
                    : "Lowercase letters, numbers and underscores only."}
                </p>
                {fieldError("name") && <p className="text-destructive text-xs">{fieldError("name")}</p>}
              </div>
              <div className="space-y-2">
                <Label>
                  Language <span className="text-destructive">*</span>
                </Label>
                <Select value={language} onValueChange={setLanguage} disabled={isEdit}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {!languageKnown && language && <SelectItem value={language}>{language}</SelectItem>}
                    {LANGUAGES.map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l} ({v})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldError("language") && <p className="text-destructive text-xs">{fieldError("language")}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <Label>
                Category <span className="text-destructive">*</span>
              </Label>
              <RadioGroup value={category} onValueChange={setCategory} className="flex flex-wrap gap-4">
                {CATEGORIES.map(([v, l]) => (
                  <div key={v} className="flex items-center gap-1.5">
                    <RadioGroupItem value={v} id={`tpl-cat-${v}`} />
                    <Label htmlFor={`tpl-cat-${v}`} className="cursor-pointer font-normal">
                      {l}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {fieldError("category") && <p className="text-destructive text-xs">{fieldError("category")}</p>}
            </div>
          </div>

          {/* Components */}
          <div className="bg-card space-y-4 rounded-xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Components</h3>
              {addable.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {addable.map((t) => (
                    <Button
                      key={t}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => addComponent(t)}
                    >
                      <Plus className="h-3 w-3" /> {t.charAt(0) + t.slice(1).toLowerCase()}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {fieldError("components") && <p className="text-destructive text-xs">{fieldError("components")}</p>}

            {components.map((comp, idx) => (
              <div key={`${comp.type}-${idx}`}>
                {comp.type === "HEADER" && (
                  <HeaderBlock
                    comp={comp}
                    phoneNumberId={phoneNumberId}
                    onChange={(u) => updateComp(idx, u)}
                    onRemove={() => removeComp(idx)}
                  />
                )}
                {comp.type === "BODY" && <BodyBlock comp={comp} onChange={(u) => updateComp(idx, u)} />}
                {comp.type === "FOOTER" && (
                  <SectionCard title="Footer" onRemove={() => removeComp(idx)}>
                    <Input
                      value={comp.text ?? ""}
                      onChange={(e) => updateComp(idx, { ...comp, text: e.target.value })}
                      placeholder="Footer text"
                      maxLength={60}
                    />
                  </SectionCard>
                )}
                {comp.type === "BUTTONS" && (
                  <ButtonsBlock comp={comp} onChange={(u) => updateComp(idx, u)} onRemove={() => removeComp(idx)} />
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={processing}>
              {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {processing ? "Submitting…" : isEdit ? "Save changes" : "Submit for approval"}
            </Button>
            <Button variant="outline" asChild>
              <Link href="/app/whatsapp/templates">Cancel</Link>
            </Button>
          </div>
        </form>

        {/* Live preview */}
        <aside className="space-y-2 lg:sticky lg:top-4">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">Preview</h3>
          <div className="bg-card rounded-xl border p-3">
            <TemplatePreview
              components={components as TemplatePreviewComponent[]}
              variables={{
                header: components.find((c) => c.type === "HEADER")?.example?._map,
                body: components.find((c) => c.type === "BODY")?.example?._map,
              }}
            />
          </div>
          <p className="text-muted-foreground text-xs">
            {"Placeholders without an example value are shown as {{n}}."}
          </p>
        </aside>
      </div>
    </div>
  )
}
