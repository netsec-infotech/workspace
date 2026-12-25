"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { toast } from "sonner"
import {
  Phone,
  StickyNote,
  Mail,
  MessageCircle,
  Users,
  ArrowRight,
  Flame,
  UserCheck,
  Sparkles,
  Clock,
  Globe,
  MapPin,
  Loader2,
  Star,
  History,
  BarChart3,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { ScoreBadge, FollowUpBadge } from "./lead-badges"
import type { BoardStage, LeadActivityRow, LeadDetail } from "./pipeline-types"

const TYPE_ICONS: Record<string, typeof Phone> = {
  call: Phone,
  note: StickyNote,
  email: Mail,
  whatsapp: MessageCircle,
  meeting: Users,
  stage_changed: ArrowRight,
  qualified: Flame,
  pushed_to_contacts: UserCheck,
  created: Sparkles,
  rescored: Sparkles,
}

const TIMELINE_TONES: Record<string, string> = {
  qualified: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  stage_changed: "bg-brand-gradient-soft text-brand",
  pushed_to_contacts: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
}

/** Label keys per activity type — LogActivityForm.jsx resolves leads.activity_<type>. */
const TYPE_LABEL_KEYS: Record<string, string> = {
  call: "leads.activity_call",
  note: "leads.activity_note",
  whatsapp: "leads.activity_whatsapp",
  email: "leads.activity_email",
  meeting: "leads.activity_meeting",
}

/** Label keys per call outcome — LogActivityForm.jsx resolves leads.outcome_<outcome>. */
const OUTCOME_LABEL_KEYS: Record<string, string> = {
  answered: "leads.outcome_answered",
  no_answer: "leads.outcome_no_answer",
  voicemail: "leads.outcome_voicemail",
  wrong_number: "leads.outcome_wrong_number",
  not_interested: "leads.outcome_not_interested",
  interested: "leads.outcome_interested",
}

const typeLabel = (t: TFunction, type: string) =>
  TYPE_LABEL_KEYS[type] ? t(TYPE_LABEL_KEYS[type]) : type

const outcomeLabel = (t: TFunction, outcome: string) =>
  OUTCOME_LABEL_KEYS[outcome] ? t(OUTCOME_LABEL_KEYS[outcome]) : outcome

/** "3 minutes ago" without pulling in a date library. */
function relativeTime(iso: string, t: TFunction): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ]
  for (const [unit, secs] of units) {
    if (Math.abs(seconds) >= secs) {
      return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
        Math.round(seconds / secs),
        unit
      )
    }
  }
  return t("leads.just_now")
}

function headline(a: LeadActivityRow, t: TFunction): string {
  const meta = (a.meta ?? {}) as Record<string, unknown>
  switch (a.type) {
    case "stage_changed":
      return t("leads.activity_stage_changed", {
        from: meta.from || t("leads.stage_none"),
        to: meta.to ?? "",
      })
    case "qualified":
      return t("leads.activity_qualified", { score: meta.score ?? "" })
    case "pushed_to_contacts":
      return t("leads.activity_pushed_to_contacts")
    case "created":
      return t("leads.activity_created")
    case "rescored":
      return t("leads.activity_rescored")
    default:
      return typeLabel(t, a.type)
  }
}

function ActivityTimeline({ activities }: { activities: LeadActivityRow[] }) {
  const { t } = useTranslation()
  if (!activities.length) {
    return (
      <p className="text-muted-foreground py-6 text-center text-sm">
        {t("leads.no_activity_yet")}
      </p>
    )
  }

  return (
    <ol className="relative space-y-4 pl-6">
      {/* The rail the dots sit on. */}
      <span className="bg-border absolute top-2 bottom-2 left-[11px] w-px" aria-hidden="true" />

      {activities.map((a) => {
        const Icon = TYPE_ICONS[a.type] ?? StickyNote
        const tone = TIMELINE_TONES[a.type] ?? "bg-muted text-muted-foreground"
        const outcome = (a.meta as Record<string, unknown> | null)?.outcome as string | undefined

        return (
          <li key={a.id} className="relative">
            <span
              className={cn(
                "ring-background absolute -left-6 flex h-[22px] w-[22px] items-center justify-center rounded-full ring-4",
                tone
              )}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
            </span>

            <div className="flex flex-wrap items-baseline gap-x-2">
              <p className="text-sm font-medium">{headline(a, t)}</p>
              {outcome && (
                <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-xs">
                  {outcomeLabel(t, outcome)}
                </span>
              )}
            </div>

            {a.body && (
              <p className="text-muted-foreground mt-0.5 text-sm whitespace-pre-wrap">{a.body}</p>
            )}

            <p className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <time dateTime={a.occurred_at} title={new Date(a.occurred_at).toLocaleString()}>
                {relativeTime(a.occurred_at, t)}
              </time>
              <span>· {a.user?.name ?? t("leads.by_system")}</span>
            </p>
          </li>
        )
      })}
    </ol>
  )
}

/** Shortcuts instead of a date picker — a rep chasing leads wants "in 3 days", not a calendar. */
const PRESETS = [
  { key: "leads.preset_tomorrow", days: 1 },
  { key: "leads.preset_in_3_days", days: 3 },
  { key: "leads.preset_next_week", days: 7 },
]

/** `datetime-local` needs local time, not the UTC that toISOString() would give. */
function atNineAmIn(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(9, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function LogActivityForm({
  detail,
  stages,
  types,
  outcomes,
  onLogged,
}: {
  detail: LeadDetail
  stages: BoardStage[]
  types: readonly string[]
  outcomes: readonly string[]
  onLogged: () => void
}) {
  const { t } = useTranslation()
  const [type, setType] = useState<string>("call")
  const [body, setBody] = useState("")
  const [outcome, setOutcome] = useState("")
  const [followUp, setFollowUp] = useState("")
  const [clearFollowUp, setClearFollowUp] = useState(false)
  const [stageId, setStageId] = useState(String(detail.lead.stage_id ?? ""))
  const [busy, setBusy] = useState(false)
  const [bodyError, setBodyError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    // LogActivityForm.jsx: a note needs a body — validated inline, not as a toast.
    if (type === "note" && !body.trim()) {
      setBodyError(t("leads.note_body_required"))
      return
    }
    setBodyError(null)
    setBusy(true)
    const res = await fetch(`/api/app/leads/pipeline/${detail.lead.id}/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        body: body || null,
        outcome: type === "call" && outcome ? outcome : null,
        next_follow_up_at: followUp || null,
        clear_follow_up: clearFollowUp,
        stage_id: stageId ? Number(stageId) : null,
      }),
    })
    setBusy(false)
    if (res.ok) {
      toast.success(t("leads.activity_logged"))
      setBody("")
      setOutcome("")
      setFollowUp("")
      setClearFollowUp(false)
      onLogged()
    } else {
      const b = await res.json().catch(() => ({}))
      if (b?.errors?.body?.[0]) setBodyError(b.errors.body[0])
      else toast.error(b?.message || t("leads.activity_log_failed"))
    }
  }

  return (
    <form onSubmit={submit} className="bg-muted/40 space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap gap-1.5">
        {types.map((ty) => {
          const Icon = TYPE_ICONS[ty] ?? StickyNote
          const active = type === ty
          return (
            <button
              key={ty}
              type="button"
              onClick={() => setType(ty)}
              aria-pressed={active}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-background hover:bg-accent text-muted-foreground"
              )}
            >
              <Icon className="h-3 w-3" />
              {typeLabel(t, ty)}
            </button>
          )
        })}
      </div>

      <div className="space-y-1">
        <Textarea
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            if (bodyError) setBodyError(null)
          }}
          rows={2}
          maxLength={2000}
          placeholder={t("leads.activity_body_placeholder")}
          aria-label={t("leads.activity_body_placeholder")}
          aria-invalid={bodyError ? true : undefined}
        />
        {bodyError && <p className="text-destructive text-xs">{bodyError}</p>}
      </div>

      {type === "call" && (
        <div className="flex flex-wrap gap-1.5">
          {outcomes.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOutcome(outcome === o ? "" : o)}
              aria-pressed={outcome === o}
              className={cn(
                "rounded-md border px-2 py-0.5 text-xs transition-colors",
                outcome === o
                  ? "border-brand bg-brand-gradient-soft text-brand"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              {outcomeLabel(t, o)}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="next-follow-up" className="text-xs">
            {t("leads.next_follow_up")}
          </Label>
          <Input
            id="next-follow-up"
            type="datetime-local"
            className="text-xs"
            value={followUp}
            onChange={(e) => {
              setFollowUp(e.target.value)
              setClearFollowUp(false)
            }}
          />
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setFollowUp(atNineAmIn(p.days))
                  setClearFollowUp(false)
                }}
                className="bg-muted hover:bg-accent rounded px-1.5 py-0.5 text-xs"
              >
                {t(p.key)}
              </button>
            ))}
            {detail.lead.next_follow_up_at && (
              <button
                type="button"
                onClick={() => {
                  setFollowUp("")
                  setClearFollowUp(true)
                }}
                className={cn(
                  "rounded px-1.5 py-0.5 text-xs",
                  clearFollowUp
                    ? "bg-destructive text-white"
                    : "bg-muted hover:bg-accent"
                )}
              >
                {t("leads.clear_follow_up")}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="log-stage" className="text-xs">
            {t("leads.move_to_stage")}
          </Label>
          <select
            id="log-stage"
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className="border-input bg-background h-9 w-full rounded-md border px-2 text-xs"
          >
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="text-muted-foreground text-xs">
            {t("leads.move_with_log_hint")}
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={busy}>
          {t("leads.log_activity")}
        </Button>
      </div>
    </form>
  )
}

/** Per-rule progress bars — LeadDetailModal.jsx ScoreBreakdown. */
function ScoreBreakdown({
  breakdown,
}: {
  breakdown: { rule: string; detail: string; points: number; max: number }[]
}) {
  const { t } = useTranslation()
  if (breakdown.length === 0) {
    return (
      <p className="text-muted-foreground py-6 text-center text-sm">{t("leads.not_scored_yet")}</p>
    )
  }
  return (
    <div>
      <h3 className="text-sm font-semibold">{t("leads.why_this_score")}</h3>
      <ul className="mt-3 space-y-3">
        {breakdown.map((row) => (
          <li key={row.rule}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{row.detail}</span>
              <span className="text-muted-foreground shrink-0 font-medium tabular-nums">
                {row.points} / {row.max}
              </span>
            </div>
            <div className="bg-muted mt-1 h-1.5 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full transition-all"
                style={{ width: `${row.max > 0 ? (row.points / row.max) * 100 : 0}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LeadDetailModal({
  detail,
  stages,
  activityTypes,
  callOutcomes,
  loading,
  onClose,
  onChanged,
}: {
  detail: LeadDetail | null
  stages: BoardStage[]
  activityTypes: readonly string[]
  callOutcomes: readonly string[]
  loading: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const { t } = useTranslation()
  const open = loading || !!detail

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {loading || !detail ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {detail.lead.name || t("leads.unnamed")}
                <ScoreBadge band={detail.lead.score_band} score={detail.lead.score} />
                <FollowUpBadge date={detail.lead.next_follow_up_at} />
              </DialogTitle>
              {detail.lead.category && (
                <p className="text-muted-foreground text-sm">{detail.lead.category}</p>
              )}
            </DialogHeader>

            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {detail.lead.phone && (
                <a
                  href={`tel:${detail.lead.phone.replace(/[^\d+]/g, "")}`}
                  className="hover:text-foreground inline-flex items-center gap-1"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {detail.lead.phone}
                </a>
              )}
              {detail.lead.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {detail.lead.email}
                </span>
              )}
              {detail.lead.website && (
                <a
                  href={detail.lead.website}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="hover:text-foreground inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {t("leads.website")}
                </a>
              )}
              {detail.lead.rating != null && detail.lead.rating > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5" />
                  {t("leads.rating_summary", {
                    rating: detail.lead.rating.toFixed(1),
                    count: detail.lead.review_count,
                  })}
                </span>
              )}
              {detail.lead.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {detail.lead.address}
                </span>
              )}
            </div>

            <LogActivityForm
              detail={detail}
              stages={stages}
              types={activityTypes}
              outcomes={callOutcomes}
              onLogged={onChanged}
            />

            {/* LeadDetailModal.jsx TABS: history | score */}
            <Tabs defaultValue="history" className="pt-2">
              <TabsList>
                <TabsTrigger value="history">
                  <History className="mr-1.5 h-3.5 w-3.5" /> {t("leads.tab_history")}
                </TabsTrigger>
                <TabsTrigger value="score">
                  <BarChart3 className="mr-1.5 h-3.5 w-3.5" /> {t("leads.tab_score")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="history" className="pt-3">
                <ActivityTimeline activities={detail.activities} />
              </TabsContent>
              <TabsContent value="score" className="pt-3">
                <ScoreBreakdown breakdown={detail.lead.score_breakdown ?? []} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
