"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  MessageSquare,
  Mail,
  Users,
  Send,
  Save,
  AlertCircle,
  CheckCircle2,
  Check,
  ChevronsUpDown,
  Variable,
  Clock,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { TimezonePicker } from "@/components/ui/timezone-picker"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { MediaUpload } from "@/components/automation/media-upload"
import { TemplatePreview, type TemplatePreviewComponent } from "@/components/whatsapp/template-preview"
import { EmailEditor, TokenPickerInline } from "@/components/broadcasting/email-editor"
import { formatInTz } from "@/lib/format-tz"
import { cn } from "@/lib/utils"
import {
  deriveSlotsFromTemplate,
  firstMissingSlot,
  hydrateSlots,
  pickTemplateBodyText,
  renderSlotPreview,
  sameSlotShape,
  slotPreviewVariables,
  slotsToMetaComponents,
  type ContactToken,
  type MediaKind,
  type Slot,
  type SlotSection,
} from "@/modules/broadcasting/services/template-slots"
import { campaignChannels } from "@/modules/inbox/services/channel-registry"
import { sanitizeHtml } from "@/lib/sanitize-html"

/**
 * Campaign wizard — port of Pages/Broadcasting/Campaigns/CampaignForm.jsx.
 * Five steps (channel → audience → content → schedule → review), draft
 * autosave, WhatsApp template variable/header-media slots, the email editor
 * (templates / visual / HTML / AI), tracking + reply-to, and the live preview
 * pane on the right.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Option {
  id: number
  name: string
  meta?: string
}

type Channel = "whatsapp" | "sms" | "email"
type AudienceType = "segment" | "tag" | "contact_list" | "csv"

interface WhatsAppTemplate {
  id: number
  name: string
  language: string
  status: string
  category?: string | null
  waba_id: string | null
  components: unknown
}

interface ChannelAccount {
  id: number
  channel: string
  display_name: string
  phone_number_id: string | null
  business_account_id: string | null
  status: string
}

interface AudiencePreview {
  matched: number
  deliverable: number
  sample: { id: number; first_name: string | null; last_name: string | null; phone_e164: string | null; email: string | null }[]
}

interface CampaignRow {
  uuid: string
  name: string
  channel: string
  status: string
  audience_type: string
  audience_ref: string | null
  whatsapp_phone_number_id: string | null
  template_ref: unknown
  payload_json: unknown
  timezone: string | null
  schedule_at: string | null
}

interface FormState {
  name: string
  channel: Channel
  whatsapp_phone_number_id: string
  audience_type: AudienceType
  audience_ref: string
  template_name: string
  template_language: string
  /** Send-shape components already saved on the campaign (hydrates the slots on edit). */
  saved_components: unknown
  body: string
  subject: string
  from_name: string
  from_email: string
  reply_to: string
  track_opens: boolean
  track_clicks: boolean
  schedule_at: string
  timezone: string
}

// ─── Personalization tokens (CampaignPersonalizer::availableContactTokens) ────

const CONTACT_TOKENS: ContactToken[] = [
  { key: "{{contact.first_name}}", label: "First name" },
  { key: "{{contact.last_name}}", label: "Last name" },
  { key: "{{contact.name}}", label: "Full name" },
  { key: "{{contact.email}}", label: "Email" },
  { key: "{{contact.phone_e164}}", label: "Phone (E.164)" },
  { key: "{{contact.country}}", label: "Country" },
  { key: "{{contact.language}}", label: "Language" },
]

const STEPS = ["Channel", "Audience", "Content", "Schedule", "Review"] as const
const CAMPAIGN_CHANNELS = campaignChannels()
const CHANNEL_LABEL: Record<string, string> = Object.fromEntries(
  CAMPAIGN_CHANNELS.map((c) => [c.key, c.brand])
)
const STATUS_ORDER: Record<string, number> = { APPROVED: 0, PENDING: 1, PAUSED: 2 }

// ─── Timezone helpers ─────────────────────────────────────────────────────────

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

/** Offset (ms) of a timezone at a given instant. */
function tzOffsetMs(date: Date, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
  const map: Record<string, number> = {}
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = Number(p.value)
  }
  const asUTC = Date.UTC(map.year, map.month - 1, map.day, map.hour === 24 ? 0 : map.hour, map.minute, map.second)
  return asUTC - date.getTime()
}

/** "2026-07-12T15:30" wall-clock in `tz` → UTC ISO 8601 string. */
export function wallToUtcIso(local: string, tz: string): string | null {
  if (!local) return null
  const [datePart, timePart] = local.split("T")
  if (!datePart || !timePart) return null
  const [y, mo, d] = datePart.split("-").map(Number)
  const [h, mi] = timePart.split(":").map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0)
  const offset = tzOffsetMs(new Date(guess), tz)
  return new Date(guess - offset).toISOString()
}

/** UTC ISO 8601 → "YYYY-MM-DDTHH:mm" wall-clock in `tz` (for datetime-local). */
export function utcToWall(iso: string, tz: string): string {
  const date = new Date(iso)
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
  const map: Record<string, string> = {}
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value
  }
  const hh = map.hour === "24" ? "00" : map.hour
  return `${map.year}-${map.month}-${map.day}T${hh}:${map.minute}`
}

// ─── Public wrapper — fetches edit data / audiences, then mounts the form once ──

export function CampaignWizard({
  segments: segmentsProp,
  tags: tagsProp,
  uuid,
  mode = "create",
  onDone,
}: {
  segments?: Option[]
  tags?: Option[]
  uuid?: string
  mode?: "create" | "edit"
  onDone?: (uuid: string) => void
}) {
  const needAudiences = !segmentsProp || !tagsProp
  const segmentsQuery = useQuery({
    queryKey: ["campaign-segments"],
    enabled: needAudiences,
    queryFn: async (): Promise<Option[]> => {
      const r = await fetch("/api/app/segments")
      const rows = r.ok ? ((await r.json()) as { id: number; name: string; type?: string; contact_count?: number }[]) : []
      return rows.map((s) => ({
        id: s.id,
        name: s.name,
        meta: `${s.type ?? ""}${s.contact_count ? ` · ${s.contact_count} contacts` : ""}`.trim(),
      }))
    },
  })
  const tagsQuery = useQuery({
    queryKey: ["campaign-tags"],
    enabled: needAudiences,
    queryFn: async (): Promise<Option[]> => {
      const r = await fetch("/api/app/tags")
      const rows = r.ok ? ((await r.json()) as { id: number; name: string }[]) : []
      return rows.map((t) => ({ id: t.id, name: t.name }))
    },
  })

  const campaignQuery = useQuery({
    queryKey: ["campaign-edit", uuid],
    enabled: mode === "edit" && !!uuid,
    queryFn: async (): Promise<CampaignRow> => {
      const r = await fetch(`/api/app/campaigns/${uuid}`)
      if (!r.ok) throw new Error("Could not load the campaign.")
      const { campaign } = (await r.json()) as { campaign: CampaignRow }
      return campaign
    },
  })

  const segments = segmentsProp ?? segmentsQuery.data ?? []
  const tags = tagsProp ?? tagsQuery.data ?? []

  const loading =
    (needAudiences && (segmentsQuery.isLoading || tagsQuery.isLoading)) ||
    (mode === "edit" && campaignQuery.isLoading)

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  return (
    <WizardForm
      key={campaignQuery.data?.uuid ?? "new"}
      initial={mapInitial(campaignQuery.data)}
      initialUuid={mode === "edit" ? (uuid ?? null) : null}
      segments={segments}
      tags={tags}
      mode={mode}
      onDone={onDone}
    />
  )
}

function mapInitial(c?: CampaignRow): FormState {
  const tz = c?.timezone || browserTz()
  const payload = (c?.payload_json ?? {}) as Record<string, unknown>
  const tpl = (c?.template_ref ?? {}) as Record<string, unknown>
  return {
    name: c?.name ?? "",
    channel: (c?.channel as Channel) ?? "whatsapp",
    whatsapp_phone_number_id: c?.whatsapp_phone_number_id ?? "",
    audience_type: (c?.audience_type as AudienceType) ?? "segment",
    audience_ref: c?.audience_ref ?? "",
    template_name: (tpl.name as string) ?? "",
    template_language: (tpl.language as string) ?? "en",
    saved_components: Array.isArray(tpl.components) ? tpl.components : [],
    body: (payload.body as string) ?? "",
    subject: (payload.subject as string) ?? "",
    from_name: (payload.from_name as string) ?? "",
    from_email: (payload.from_email as string) ?? "",
    reply_to: (payload.reply_to as string) ?? "",
    track_opens: payload.track_opens === undefined ? true : payload.track_opens !== false,
    track_clicks: payload.track_clicks === true,
    schedule_at: c?.schedule_at ? utcToWall(c.schedule_at, tz) : "",
    timezone: tz,
  }
}

// ─── Stateful form ─────────────────────────────────────────────────────────────

function WizardForm({
  initial,
  initialUuid,
  segments,
  tags,
  mode,
  onDone,
}: {
  initial: FormState
  initialUuid: string | null
  segments: Option[]
  tags: Option[]
  mode: "create" | "edit"
  onDone?: (uuid: string) => void
}) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<FormState>(initial)
  // User edits to the template slots, keyed by the template they belong to —
  // a different template pick simply falls back to freshly derived slots.
  const [slotEdits, setSlotEdits] = useState<{ key: string; sections: SlotSection[] } | null>(null)
  const [draftUuid, setDraftUuid] = useState<string | null>(initialUuid)
  const [draftStatus, setDraftStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [submitting, setSubmitting] = useState(false)
  const [test, setTest] = useState({ phone: "", email: "", sending: false })
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearedStatus = useRef<ReturnType<typeof setTimeout> | null>(null)
  const formRef = useRef(form)
  const slotsRef = useRef<SlotSection[]>([])

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (clearedStatus.current) clearTimeout(clearedStatus.current)
    },
    []
  )

  const isWhatsApp = form.channel === "whatsapp"

  // ── Channel-scoped resources ─────────────────────────────────────────────
  const templates = useQuery({
    queryKey: ["wa-templates"],
    enabled: isWhatsApp,
    queryFn: async (): Promise<WhatsAppTemplate[]> => {
      const r = await fetch("/api/app/whatsapp/templates")
      const rows = r.ok ? ((await r.json()) as WhatsAppTemplate[]) : []
      return [...rows].sort(
        (a, b) =>
          (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3) ||
          a.name.localeCompare(b.name) ||
          a.language.localeCompare(b.language)
      )
    },
  })
  const accounts = useQuery({
    queryKey: ["wa-accounts"],
    enabled: isWhatsApp,
    queryFn: async (): Promise<ChannelAccount[]> => {
      const r = await fetch("/api/app/channel-accounts")
      const rows = r.ok ? ((await r.json()) as ChannelAccount[]) : []
      return rows.filter((a) => a.channel === "whatsapp" && a.phone_number_id)
    },
  })

  const phoneOptions = useMemo(() => accounts.data ?? [], [accounts.data])
  const resolvedPhoneId =
    form.whatsapp_phone_number_id || (phoneOptions.length === 1 ? (phoneOptions[0].phone_number_id ?? "") : "")

  // Templates are WABA-scoped: filter to the selected number's WABA when known.
  const filteredTemplates = useMemo(() => {
    const all = templates.data ?? []
    const phone = phoneOptions.find((p) => p.phone_number_id === resolvedPhoneId)
    if (!phone?.business_account_id) return all
    const scoped = all.filter((t) => t.waba_id === phone.business_account_id)
    return scoped.length > 0 ? scoped : all
  }, [templates.data, phoneOptions, resolvedPhoneId])

  const selectedTemplate = useMemo(
    () =>
      isWhatsApp && form.template_name
        ? (filteredTemplates.find((t) => t.name === form.template_name && t.language === form.template_language) ?? null)
        : null,
    [isWhatsApp, filteredTemplates, form.template_name, form.template_language]
  )

  // Derive parameter slots from the selected template's canonical components,
  // hydrating from the saved send-shape so editing never wipes filled values.
  const templateKey = selectedTemplate ? `${selectedTemplate.id}:${selectedTemplate.name}:${selectedTemplate.language}` : ""
  const derivedSlots = useMemo(
    () => (isWhatsApp && selectedTemplate ? hydrateSlots(deriveSlotsFromTemplate(selectedTemplate.components), form.saved_components) : []),
    [isWhatsApp, selectedTemplate, form.saved_components]
  )
  const slots = slotEdits && slotEdits.key === templateKey && sameSlotShape(slotEdits.sections, derivedSlots) ? slotEdits.sections : derivedSlots

  // Latest values for the debounced autosave (refs are written after commit).
  useEffect(() => {
    formRef.current = form
    slotsRef.current = slots
  }, [form, slots])

  // ── Audience preview ─────────────────────────────────────────────────────
  const previewEnabled =
    form.audience_type === "contact_list" ||
    ((form.audience_type === "segment" || form.audience_type === "tag") && !!form.audience_ref)
  const preview = useQuery<AudiencePreview>({
    queryKey: ["audience-preview", form.channel, form.audience_type, form.audience_ref],
    enabled: previewEnabled,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const r = await fetch("/api/app/campaigns/audience-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: form.channel,
          audience_type: form.audience_type,
          audience_ref: form.audience_ref || null,
        }),
      })
      if (!r.ok) {
        const b = await r.json().catch(() => ({}))
        throw new Error(b?.message || "Could not estimate reach.")
      }
      return r.json()
    },
  })

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }))
    scheduleSave()
  }

  function updateSlot(sectionIdx: number, slotIdx: number, patch: Partial<Slot>) {
    const sections = slots.map((s, i) =>
      i === sectionIdx ? { ...s, slots: s.slots.map((sl, j) => (j === slotIdx ? { ...sl, ...patch } : sl)) } : s
    )
    setSlotEdits({ key: templateKey, sections })
    scheduleSave()
  }

  // ── Payload marshalling ─────────────────────────────────────────────────
  function buildTemplateRef(f: FormState, s: SlotSection[]) {
    if (f.channel !== "whatsapp" || !f.template_name) return null
    // Never save `components: []` for a template that has slots: keep the
    // saved components until the slots are derived (template list still loading).
    const components =
      s.length > 0
        ? slotsToMetaComponents(s)
        : Array.isArray(f.saved_components) && f.saved_components.length > 0
          ? f.saved_components
          : []
    return { name: f.template_name, language: f.template_language, components }
  }

  function buildPayloadJson(f: FormState) {
    return f.channel === "email"
      ? {
          subject: f.subject,
          body: f.body,
          from_name: f.from_name,
          from_email: f.from_email,
          reply_to: f.reply_to,
          track_opens: f.track_opens,
          track_clicks: f.track_clicks,
        }
      : { body: f.body, subject: f.subject }
  }

  function buildBody(f: FormState, s: SlotSection[]) {
    const wa = f.channel === "whatsapp"
    return {
      name: f.name,
      channel: f.channel,
      whatsapp_phone_number_id: wa ? resolvedPhoneId || null : null,
      audience_type: f.audience_type,
      audience_ref: f.audience_ref || null,
      template_ref: buildTemplateRef(f, s),
      payload_json: buildPayloadJson(f),
      timezone: f.timezone,
      schedule_at: f.schedule_at ? wallToUtcIso(f.schedule_at, f.timezone) : null,
    }
  }

  // ── Draft autosave ──────────────────────────────────────────────────────────
  async function saveDraft(): Promise<boolean> {
    const f = formRef.current
    if (!f.name.trim()) return false
    setDraftStatus("saving")
    try {
      const res = await fetch("/api/app/campaigns/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uuid: draftUuid, ...buildBody(f, slotsRef.current) }),
      })
      if (!res.ok) throw new Error("save failed")
      const { uuid } = (await res.json()) as { uuid: string }
      setDraftUuid(uuid)
      setDraftStatus("saved")
      if (clearedStatus.current) clearTimeout(clearedStatus.current)
      clearedStatus.current = setTimeout(() => setDraftStatus("idle"), 2500)
      return true
    } catch {
      setDraftStatus("error")
      return false
    }
  }

  function scheduleSave() {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void saveDraft()
    }, 800)
  }

  async function goNext() {
    if (!validateStep()) return
    await saveDraft()
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  function validateStep(): boolean {
    if (step === 0) {
      if (!form.name.trim()) return toastFalse("Enter a campaign name.")
      if (isWhatsApp && phoneOptions.length > 1 && !resolvedPhoneId) return toastFalse("Select a WhatsApp number to send from.")
    }
    if (step === 1) {
      if ((form.audience_type === "segment" || form.audience_type === "tag") && !form.audience_ref)
        return toastFalse("Choose an audience.")
      if (form.audience_type === "csv" && !form.audience_ref.trim()) return toastFalse("Enter the uploaded CSV path.")
    }
    if (step === 2) {
      if (isWhatsApp) {
        if (!form.template_name) return toastFalse("Pick a WhatsApp template.")
        const missing = firstMissingSlot(slots)
        if (missing) return toastFalse(`Fill in every template variable (${missing}).`)
      }
      if (form.channel === "sms" && !form.body.trim()) return toastFalse("Write the SMS body.")
      if (form.channel === "email" && (!form.subject.trim() || !form.body.trim())) return toastFalse("Add a subject and body.")
    }
    return true
  }

  function toastFalse(msg: string): false {
    toast.error(msg)
    return false
  }

  // ── Finalize (create or update) ─────────────────────────────────────────────
  async function finalize() {
    if (!validateStep()) return
    setSubmitting(true)
    const body = buildBody(form, slots)
    try {
      let uuid = draftUuid
      if (uuid) {
        const res = await fetch(`/api/app/campaigns/${uuid}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.message)
      } else {
        const res = await fetch("/api/app/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.message)
        uuid = ((await res.json()) as { uuid: string }).uuid
      }
      toast.success(mode === "edit" ? "Campaign updated." : "Campaign created.")
      if (onDone && uuid) onDone(uuid)
      else router.push(`/app/campaigns/${uuid}`)
    } catch (e) {
      toast.error((e as Error)?.message || "Could not save the campaign.")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Test send ────────────────────────────────────────────────────────────────
  async function sendTest() {
    if (!draftUuid) return
    if (!test.phone && !test.email) {
      toast.error("Enter a phone or email to test.")
      return
    }
    setTest((s) => ({ ...s, sending: true }))
    try {
      await saveDraft()
      const res = await fetch(`/api/app/campaigns/${draftUuid}/test-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone_e164: test.phone || null, email: test.email || null }),
      })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(b?.message || b?.error || "Test send failed.")
      toast.success(`Test message sent (${b.message_id || "OK"}).`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setTest((s) => ({ ...s, sending: false }))
    }
  }

  const scheduleUtc = form.schedule_at ? wallToUtcIso(form.schedule_at, form.timezone) : null

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {mode === "create" && (
        <>
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link href="/app/campaigns">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to campaigns
            </Link>
          </Button>
          <PageHeader title="New campaign" />
          <PageOverview feature="campaign-wizard" />
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {/* Stepper */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {STEPS.map((label, i) => (
              <button
                key={label}
                type="button"
                onClick={async () => {
                  await saveDraft()
                  setStep(i)
                }}
                className={
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1 transition " +
                  (i === step
                    ? "bg-primary text-primary-foreground"
                    : i < step
                      ? "text-primary hover:underline"
                      : "text-muted-foreground hover:text-foreground")
                }
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border text-xs">
                  {i < step ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {label}
              </button>
            ))}
          </div>

          {step === 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Name and channel</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Campaign name</Label>
                  <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Spring promo" />
                </div>
                <div className="space-y-2">
                  <Label>Channel</Label>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {CAMPAIGN_CHANNELS.map((c) => {
                      const val = c.key as Channel
                      const Icon = c.icon === "mail" ? Mail : MessageSquare
                      const active = form.channel === val
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            setForm((f) => ({
                              ...f,
                              channel: val,
                              whatsapp_phone_number_id: val === "whatsapp" ? f.whatsapp_phone_number_id : "",
                            }))
                            scheduleSave()
                          }}
                          className={cn(
                            "flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition",
                            active ? "border-primary bg-primary/5 text-primary" : "hover:border-primary/50"
                          )}
                        >
                          <Icon className="h-6 w-6" />
                          {CHANNEL_LABEL[val]}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {isWhatsApp && (
                  <div className="space-y-2">
                    <Label>Send from</Label>
                    {accounts.isLoading ? (
                      <Skeleton className="h-9 w-full" />
                    ) : phoneOptions.length === 0 ? (
                      <p className="text-muted-foreground text-sm">Connect a WhatsApp number first under Channel Setup.</p>
                    ) : phoneOptions.length === 1 ? (
                      <div className="bg-muted/40 rounded-lg border px-3 py-2 text-sm">{phoneOptions[0].display_name}</div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {phoneOptions.map((p) => {
                          const active = resolvedPhoneId === p.phone_number_id
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setForm((f) => ({
                                  ...f,
                                  whatsapp_phone_number_id: p.phone_number_id ?? "",
                                  // Templates are WABA-scoped: reset the pick when the number changes.
                                  template_name: "",
                                  saved_components: [],
                                }))
                                scheduleSave()
                              }}
                              className={cn(
                                "rounded-xl border p-3 text-left text-sm font-medium transition",
                                active ? "border-primary bg-primary/5 text-primary" : "hover:border-primary/50"
                              )}
                            >
                              {p.display_name}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {form.channel === "email" && (
                  <>
                    <div className="space-y-4 rounded-lg border p-4">
                      <div className="text-sm font-semibold">Sender</div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label className="text-xs">From name</Label>
                          <Input value={form.from_name} onChange={(e) => set("from_name", e.target.value)} placeholder="Acme Inc." />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs">From email</Label>
                          <Input
                            type="email"
                            value={form.from_email}
                            onChange={(e) => set("from_email", e.target.value)}
                            placeholder="hello@acme.com"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs">
                          Reply-to <span className="text-muted-foreground font-normal">(optional)</span>
                        </Label>
                        <Input
                          type="email"
                          value={form.reply_to}
                          onChange={(e) => set("reply_to", e.target.value)}
                          placeholder="support@acme.com"
                        />
                      </div>
                    </div>
                    <div className="space-y-4 rounded-lg border p-4">
                      <div className="text-sm font-semibold">Tracking</div>
                      <ToggleRow
                        checked={form.track_opens}
                        onChange={(v) => set("track_opens", v)}
                        label="Open tracking"
                        description="Adds an invisible pixel so you can see who opened the email."
                      />
                      <ToggleRow
                        checked={form.track_clicks}
                        onChange={(v) => set("track_clicks", v)}
                        label="Click tracking"
                        description="Rewrites links through a tracking redirect to count clicks."
                      />
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {step === 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Select audience</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Audience type</Label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ["segment", "Segment"],
                        ["tag", "Tag"],
                        ["contact_list", "All contacts"],
                        ["csv", "CSV upload"],
                      ] as [AudienceType, string][]
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setForm((f) => ({ ...f, audience_type: val, audience_ref: val === f.audience_type ? f.audience_ref : "" }))
                          scheduleSave()
                        }}
                        className={cn(
                          "rounded-lg border p-3 text-sm font-medium transition",
                          form.audience_type === val ? "border-primary bg-primary/5 text-primary" : "hover:border-primary/50"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.audience_type === "segment" && (
                  <SearchableSelect
                    label="Segment"
                    items={segments}
                    value={form.audience_ref}
                    onChange={(v) => set("audience_ref", v)}
                    placeholder="Pick a segment"
                    emptyHint="No segments yet — create one under Contacts → Segments."
                  />
                )}

                {form.audience_type === "tag" && (
                  <SearchableSelect
                    label="Tag"
                    items={tags}
                    value={form.audience_ref}
                    onChange={(v) => set("audience_ref", v)}
                    placeholder="Pick a tag"
                    emptyHint="No tags yet — tag some contacts first."
                  />
                )}

                {form.audience_type === "csv" && (
                  <div className="space-y-2">
                    <Label>CSV path</Label>
                    <Input value={form.audience_ref} onChange={(e) => set("audience_ref", e.target.value)} placeholder="campaigns/imports/abc.csv" />
                    <p className="text-muted-foreground text-xs">
                      Path (inside the private storage/app folder) of an uploaded CSV with a{" "}
                      <span className="font-mono">phone_e164</span> or <span className="font-mono">email</span> column.
                    </p>
                  </div>
                )}

                <div className="bg-muted/40 rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Users className="h-4 w-4" /> Audience preview
                    {preview.isFetching && <Loader2 className="text-muted-foreground h-3.5 w-3.5 animate-spin" />}
                  </div>
                  {form.audience_type === "csv" ? (
                    <p className="text-muted-foreground mt-2 text-xs">Reach is estimated after the CSV is imported at launch.</p>
                  ) : preview.error ? (
                    <p className="mt-2 text-xs text-red-700 dark:text-red-400">{(preview.error as Error).message}</p>
                  ) : !previewEnabled ? (
                    <p className="text-muted-foreground mt-2 text-xs">Pick an audience to estimate reach.</p>
                  ) : (
                    <>
                      <p className="mt-2 text-sm">
                        <span className="font-semibold">{(preview.data?.matched ?? 0).toLocaleString()}</span> contacts match ·{" "}
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {(preview.data?.deliverable ?? 0).toLocaleString()}
                        </span>{" "}
                        opted in for {CHANNEL_LABEL[form.channel]}
                      </p>
                      {(preview.data?.sample.length ?? 0) > 0 && (
                        <p className="text-muted-foreground mt-1 text-xs">
                          Sample:{" "}
                          {preview.data!.sample
                            .map((c) => `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.phone_e164 || c.email)
                            .join(", ")}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {step === 2 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Message content</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {isWhatsApp && (
                  <>
                    <div className="space-y-2">
                      <Label>WhatsApp template</Label>
                      <Select
                        value={selectedTemplate ? String(selectedTemplate.id) : ""}
                        onValueChange={(v) => {
                          const tpl = filteredTemplates.find((x) => String(x.id) === v)
                          setForm((f) => ({
                            ...f,
                            template_name: tpl?.name ?? "",
                            template_language: tpl?.language ?? "en",
                            saved_components:
                              tpl && tpl.name === f.template_name && tpl.language === f.template_language ? f.saved_components : [],
                          }))
                          scheduleSave()
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select a template" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredTemplates.map((tpl) => (
                            <SelectItem key={tpl.id} value={String(tpl.id)}>
                              {tpl.name} ({tpl.language}) — {tpl.status}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!templates.isLoading && filteredTemplates.length === 0 && (
                        <p className="text-muted-foreground text-xs">
                          No templates synced yet. Create and sync one under WhatsApp → Templates.
                        </p>
                      )}
                    </div>

                    {selectedTemplate && slots.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <Variable className="h-4 w-4" /> Template variables
                        </div>
                        {slots.map((section, sIdx) => (
                          <div key={`${section.section}-${section.sub_type}-${section.button_index ?? "x"}`} className="space-y-3 rounded-lg border p-3">
                            <div className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                              {section.section}
                              {section.sub_type ? ` · ${section.sub_type}` : ""}
                              {section.button_index != null ? ` · Button ${section.button_index + 1}` : ""}
                            </div>
                            {section.slots.map((slot, slotIdx) => (
                              <SlotInput key={slotIdx} slot={slot} onChange={(patch) => updateSlot(sIdx, slotIdx, patch)} />
                            ))}
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedTemplate && slots.length === 0 && (
                      <p className="text-muted-foreground text-sm">This template has no variables — it will be sent as approved.</p>
                    )}
                  </>
                )}

                {form.channel === "sms" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label>SMS body</Label>
                      <TokenPickerInline tokens={CONTACT_TOKENS} onPick={(t) => set("body", (form.body || "") + t)} />
                    </div>
                    <Textarea
                      value={form.body}
                      onChange={(e) => set("body", e.target.value)}
                      rows={4}
                      className="min-h-[120px]"
                      placeholder="Hi {{contact.first_name}}, …"
                    />
                    <p className="text-muted-foreground text-xs">{form.body.length} characters</p>
                  </div>
                )}

                {form.channel === "email" && (
                  <EmailEditor
                    subject={form.subject}
                    body={form.body}
                    onSubjectChange={(v) => set("subject", v)}
                    onBodyChange={(v) => set("body", v)}
                    contactTokens={CONTACT_TOKENS}
                    campaignName={form.name}
                  />
                )}
              </CardContent>
            </Card>
          )}

          {step === 3 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Schedule</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground text-sm">
                  Leave blank to send on demand, or pick a future time. Once you launch, a scheduled campaign fires
                  automatically at that moment.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Send at</Label>
                    <Input type="datetime-local" value={form.schedule_at} onChange={(e) => set("schedule_at", e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Timezone</Label>
                    <TimezonePicker value={form.timezone} onChange={(tz) => set("timezone", tz)} />
                  </div>
                </div>
                {scheduleUtc && (
                  <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Clock className="h-3.5 w-3.5" /> Will be sent at
                    </div>
                    <div className="mt-1 font-mono">{formatInTz(scheduleUtc, form.timezone)}</div>
                    {form.timezone !== browserTz() && (
                      <div className="mt-0.5 text-[11px]">which is {formatInTz(scheduleUtc, browserTz())} in your browser&apos;s zone</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {step === 4 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Review and confirm</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  <Row k="Name" v={form.name || "—"} />
                  <Row k="Channel" v={CHANNEL_LABEL[form.channel]} />
                  <Row k="Audience" v={`${form.audience_type.replace("_", " ")}${form.audience_ref ? ` · ${form.audience_ref}` : ""}`} />
                  <Row k="Reachable" v={(preview.data?.deliverable ?? 0).toLocaleString()} />
                  <Row k="Schedule" v={scheduleUtc ? `${formatInTz(scheduleUtc, form.timezone)} (${form.timezone})` : "On demand"} />
                  {isWhatsApp && form.template_name && <Row k="Template" v={`${form.template_name} (${form.template_language})`} />}
                  {form.channel === "email" && (form.from_email || form.from_name) && (
                    <Row k="From" v={`${form.from_name} ${form.from_email ? `<${form.from_email}>` : ""}`.trim()} />
                  )}
                  {form.channel === "email" && form.reply_to && <Row k="Reply-to" v={form.reply_to} />}
                  {form.channel === "email" && (
                    <Row
                      k="Tracking"
                      v={[form.track_opens ? "Opens" : null, form.track_clicks ? "Clicks" : null].filter(Boolean).join(", ") || "Disabled"}
                    />
                  )}
                </dl>

                {draftUuid ? (
                  <div className="space-y-3 rounded-lg border p-4">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Send className="h-4 w-4" /> Send a test
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Uses this campaign&apos;s content with your own name for the personalization tokens.
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input placeholder="+15551234567" value={test.phone} onChange={(e) => setTest((s) => ({ ...s, phone: e.target.value }))} />
                      <Input type="email" placeholder="you@example.com" value={test.email} onChange={(e) => setTest((s) => ({ ...s, email: e.target.value }))} />
                    </div>
                    <Button type="button" variant="secondary" size="sm" disabled={test.sending || (!test.phone && !test.email)} onClick={sendTest}>
                      {test.sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      Send test
                    </Button>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-xs">Advance through the steps to save a draft, then send a test from here.</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Footer nav */}
          <div className="flex flex-wrap items-center gap-3">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep((s) => Math.max(s - 1, 0))}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
            )}
            {draftStatus === "saving" && (
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving draft…
              </span>
            )}
            {draftStatus === "saved" && (
              <span className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <Save className="h-3.5 w-3.5" /> Draft saved
              </span>
            )}
            {draftStatus === "error" && (
              <span className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400">
                <AlertCircle className="h-3.5 w-3.5" /> Draft save failed
              </span>
            )}
            {step < STEPS.length - 1 ? (
              <Button className="ml-auto" onClick={goNext} disabled={draftStatus === "saving"}>
                Next <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button className="ml-auto" onClick={finalize} disabled={submitting}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {mode === "edit" ? "Save changes" : "Create campaign"}
              </Button>
            )}
          </div>
        </div>

        <PreviewPane
          form={form}
          selectedTemplate={selectedTemplate}
          slots={slots}
          deliverable={preview.data?.deliverable ?? 0}
          fromLabel={phoneOptions.find((p) => p.phone_number_id === resolvedPhoneId)?.display_name ?? null}
          scheduleUtc={scheduleUtc}
        />
      </div>
    </div>
  )
}

// ─── Reusable bits ───────────────────────────────────────────────────────────

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="text-muted-foreground w-28 shrink-0 font-medium">{k}</dt>
      <dd>{v}</dd>
    </div>
  )
}

function ToggleRow({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  description: string
}) {
  return (
    <div className="flex items-start gap-3">
      <Switch checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-muted-foreground text-xs">{description}</div>
      </div>
    </div>
  )
}

/** Searchable single-select over segments / tags (CampaignForm.jsx SearchableSelect). */
function SearchableSelect({
  label,
  items,
  value,
  onChange,
  placeholder,
  emptyHint,
}: {
  label: string
  items: Option[]
  value: string
  onChange: (v: string) => void
  placeholder: string
  emptyHint: string
}) {
  const [open, setOpen] = useState(false)
  const selected = items.find((i) => String(i.id) === String(value))
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
            <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected?.name ?? placeholder}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search…" />
            <CommandList>
              <CommandEmpty>{emptyHint}</CommandEmpty>
              <CommandGroup>
                {items.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={`${item.name} ${item.id}`}
                    onSelect={() => {
                      onChange(String(item.id))
                      setOpen(false)
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", String(item.id) === String(value) ? "opacity-100" : "opacity-0")} />
                    <span className="flex-1 truncate">{item.name}</span>
                    {item.meta && <span className="text-muted-foreground ml-2 text-xs">{item.meta}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}

/** One template parameter: static text, a contact variable, or header media (upload / link). */
function SlotInput({ slot, onChange }: { slot: Slot; onChange: (patch: Partial<Slot>) => void }) {
  if (slot.mediaKind) return <MediaSlotInput slot={slot} mediaKind={slot.mediaKind} onChange={onChange} />
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">{slot.label}</span>
        <div className="flex gap-1">
          {(["static", "variable"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => onChange({ kind, value: slot.kind === kind ? slot.value : "" })}
              className={cn(
                "rounded-md px-2 py-0.5 text-xs",
                slot.kind === kind ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {kind === "static" ? "Static text" : "Contact field"}
            </button>
          ))}
        </div>
      </div>
      {slot.kind === "variable" ? (
        <Select value={slot.value} onValueChange={(v) => onChange({ value: v })}>
          <SelectTrigger>
            <SelectValue placeholder="Select a contact field" />
          </SelectTrigger>
          <SelectContent>
            {CONTACT_TOKENS.map((t) => (
              <SelectItem key={t.key} value={t.key}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input value={slot.value} onChange={(e) => onChange({ value: e.target.value })} placeholder="Enter a value" />
      )}
    </div>
  )
}

/**
 * Header media slot: upload to the media library (public URL) or paste a link.
 * Either way the stored value is a URL; delivery uploads it to WhatsApp and
 * sends by media id.
 */
function MediaSlotInput({ slot, mediaKind, onChange }: { slot: Slot; mediaKind: MediaKind; onChange: (patch: Partial<Slot>) => void }) {
  const accept = mediaKind === "image" ? "image/*" : mediaKind === "video" ? "video/*" : "application/pdf"
  const ext = mediaKind === "image" ? "jpg" : mediaKind === "video" ? "mp4" : "pdf"
  return (
    <div className="space-y-2">
      <span className="text-muted-foreground text-xs">{slot.label}</span>
      <MediaUpload value={slot.value} onChange={(url) => onChange({ value: url })} accept={accept} placeholder={`https://example.com/file.${ext}`} />
      {mediaKind === "document" && (
        <Input value={slot.filename ?? ""} onChange={(e) => onChange({ filename: e.target.value })} placeholder="Filename shown to the recipient (optional)" />
      )}
      {slot.value && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <a href={slot.value} target="_blank" rel="noreferrer" className="truncate underline">
            {mediaKind === "image" ? "Image set" : mediaKind === "video" ? "Video set" : "File set"}
          </a>
        </div>
      )}
    </div>
  )
}

/** Right-hand live preview + at-a-glance summary (CampaignForm.jsx PreviewPane). */
function PreviewPane({
  form,
  selectedTemplate,
  slots,
  deliverable,
  fromLabel,
  scheduleUtc,
}: {
  form: FormState
  selectedTemplate: WhatsAppTemplate | null
  slots: SlotSection[]
  deliverable: number
  fromLabel: string | null
  scheduleUtc: string | null
}) {
  let content: React.ReactNode = null
  if (form.channel === "whatsapp") {
    const components = Array.isArray(selectedTemplate?.components)
      ? (selectedTemplate!.components as TemplatePreviewComponent[])
      : null
    const header = slots.find((s) => s.section === "header" && s.slots[0]?.mediaKind === "image")
    content = components ? (
      <TemplatePreview
        components={components}
        variables={{
          body: slotPreviewVariables(slots, CONTACT_TOKENS),
          header: Object.fromEntries(
            (slots.find((s) => s.section === "header" && s.sub_type === "text")?.slots ?? []).map((sl, i) => [String(i + 1), sl.value || "___"])
          ),
        }}
        headerMediaUrl={header?.slots[0]?.value || null}
      />
    ) : (
      <div className="rounded-2xl rounded-tl-none bg-emerald-50 px-3 py-2 text-sm whitespace-pre-line dark:bg-emerald-900/20">
        {renderSlotPreview(pickTemplateBodyText(selectedTemplate?.components), slots, "body", CONTACT_TOKENS) || "—"}
      </div>
    )
  } else if (form.channel === "sms") {
    content = (
      <div className="rounded-2xl rounded-tl-none bg-blue-50 px-3 py-2 text-sm whitespace-pre-line dark:bg-blue-900/20">
        {form.body || "—"}
      </div>
    )
  } else {
    content = (
      <div className="space-y-2">
        <div className="text-muted-foreground text-xs tracking-wide uppercase">Subject</div>
        <div className="text-sm font-medium">{form.subject || "—"}</div>
        <div
          className="prose prose-sm dark:prose-invert max-h-80 max-w-none overflow-auto text-sm"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(form.body) || "—" }}
        />
      </div>
    )
  }

  return (
    <aside className="space-y-4">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Eye className="h-4 w-4" /> Live preview
          </div>
          <div className="mt-3">{content}</div>
          <p className="text-muted-foreground mt-3 text-xs">
            Variables like <span className="font-mono">{"{{contact.first_name}}"}</span> are replaced per recipient at send time.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-1 pt-6 text-xs">
          <div className="font-medium">At a glance</div>
          <Glance k="Channel" v={CHANNEL_LABEL[form.channel]} />
          {form.channel === "whatsapp" && fromLabel && <Glance k="From" v={fromLabel} />}
          {form.channel === "email" && form.from_email && (
            <Glance k="From" v={form.from_name ? `${form.from_name} <${form.from_email}>` : form.from_email} />
          )}
          <Glance k="Audience" v={form.audience_type.replace("_", " ")} />
          <Glance k="Reachable" v={deliverable.toLocaleString()} accent />
          {scheduleUtc && <Glance k="Schedule" v={formatInTz(scheduleUtc, form.timezone)} />}
        </CardContent>
      </Card>
    </aside>
  )
}

function Glance({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{k}</span>
      <span className={cn("truncate text-right font-medium", accent && "text-emerald-700 dark:text-emerald-400")}>{v}</span>
    </div>
  )
}
