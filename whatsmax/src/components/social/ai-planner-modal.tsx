"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Sparkles,
  Loader2,
  ChevronLeft,
  Calendar,
  AlertCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { TimezonePicker } from "@/components/ui/timezone-picker"
import { CHAR_LIMITS, NETWORK_LABELS, SocialBrandIcon, type SocialNetwork } from "@/components/social/networks"
import type { ComposerAccount } from "@/components/social/composer-form"
import { tzLocalToUtcIso, utcToTzLocal } from "@/modules/social/tz"

// labelKey resolved with t() at render time (AiPlannerModal.jsx tones).
const TONES = [
  { value: "professional", labelKey: "social.tone_professional" },
  { value: "casual", labelKey: "social.tone_casual" },
  { value: "humorous", labelKey: "social.tone_humorous" },
  { value: "inspirational", labelKey: "social.tone_inspirational" },
  { value: "educational", labelKey: "social.tone_educational" },
] as const

interface PlannedPost {
  title: string
  body: string
  suggested_time: string | null
  rationale: string
  scheduled_at_local: string
  approved: boolean
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

/**
 * AI content-calendar planner — port of the Laravel AiPlannerModal. A two-step
 * flow: a brief (topic/tone/dates/accounts) → POST /ai-plan, then a review step
 * where the user edits/approves posts → POST /posts/bulk to schedule them.
 */
export function AiPlannerModal({
  accounts,
  onScheduled,
  userTimezone,
}: {
  accounts: ComposerAccount[]
  onScheduled?: () => void
  /** The signed-in user's IANA zone (users.timezone). */
  userTimezone?: string | null
}) {
  const { t } = useTranslation()
  // Suggested / edited times are wall-clock values in this zone (AiPlannerModal.jsx).
  const [timezone, setTimezone] = useState<string>(() => userTimezone || browserTz())
  const today = todayDate()

  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<"brief" | "review">("brief")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [posts, setPosts] = useState<PlannedPost[]>([])

  const [brief, setBrief] = useState({
    topic: "",
    campaign_goal: "",
    tone: "professional",
    post_count: 7,
    start_date: today,
    end_date: addDays(today, 13),
    target_accounts: accounts.map((a) => a.id),
  })

  function resetAndClose(next: boolean) {
    setOpen(next)
    if (!next) {
      setStep("brief")
      setError("")
      setPosts([])
      setLoading(false)
      setBrief({
        topic: "",
        campaign_goal: "",
        tone: "professional",
        post_count: 7,
        start_date: today,
        end_date: addDays(today, 13),
        target_accounts: accounts.map((a) => a.id),
      })
    }
  }

  const selectedAccounts = accounts.filter((a) => brief.target_accounts.includes(a.id))
  const minLimit =
    selectedAccounts.length > 0
      ? Math.min(...selectedAccounts.map((a) => CHAR_LIMITS[a.network as SocialNetwork] ?? 5000))
      : 5000

  function toggleAccount(id: number) {
    setBrief((p) => ({
      ...p,
      target_accounts: p.target_accounts.includes(id)
        ? p.target_accounts.filter((x) => x !== id)
        : [...p.target_accounts, id],
    }))
  }

  async function generate() {
    setError("")
    setLoading(true)
    try {
      const res = await fetch("/api/app/social/posts/ai-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: brief.topic,
          campaign_goal: brief.campaign_goal || null,
          tone: brief.tone,
          post_count: brief.post_count,
          start_date: brief.start_date,
          end_date: brief.end_date,
          target_accounts: brief.target_accounts,
          timezone,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(
          json?.errors?.topic?.[0] ?? json?.message ?? t("social.generation_failed")
        )
        return
      }
      const planned: PlannedPost[] = (json.posts ?? []).map(
        (p: { title?: string; body: string; suggested_time?: string | null; rationale?: string }) => ({
          title: p.title ?? "",
          body: p.body,
          suggested_time: p.suggested_time ?? null,
          rationale: p.rationale ?? "",
          scheduled_at_local: utcToTzLocal(p.suggested_time ?? null, timezone),
          approved: true,
        })
      )
      setPosts(planned)
      setStep("review")
    } catch {
      setError(t("social.network_error"))
    } finally {
      setLoading(false)
    }
  }

  function updatePost(i: number, patch: Partial<PlannedPost>) {
    setPosts((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  }

  const approvedCount = posts.filter((p) => p.approved).length

  function toggleAll() {
    const allOn = approvedCount === posts.length
    setPosts((prev) => prev.map((p) => ({ ...p, approved: !allOn })))
  }

  async function schedule() {
    setError("")
    const toCreate = posts
      .filter((p) => p.approved)
      .map((p) => ({
        title: p.title || null,
        body: p.body,
        scheduled_at: p.scheduled_at_local ? tzLocalToUtcIso(p.scheduled_at_local, timezone) : null,
        timezone,
        target_accounts: brief.target_accounts,
        ai_prompt: brief.topic,
      }))

    if (toCreate.length === 0) {
      setError(t("social.select_one_post"))
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/app/social/posts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ posts: toCreate }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 402) {
        setError(json?.message ?? t("social.plan_limit_reached"))
        return
      }
      if (!res.ok || !json.success) {
        const firstError =
          json?.errors && typeof json.errors === "object"
            ? (Object.values(json.errors)[0] as string[] | string)
            : null
        setError(
          (Array.isArray(firstError) ? firstError[0] : firstError) ||
            json?.message ||
            t("social.scheduling_failed")
        )
        return
      }
      toast.success(
        toCreate.length === 1
          ? t("social.posts_scheduled", { count: toCreate.length })
          : t("social.posts_scheduled_plural", { count: toCreate.length })
      )
      resetAndClose(false)
      onScheduled?.()
    } catch {
      setError(t("social.network_error"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={accounts.length === 0}
      >
        <Sparkles className="mr-2 h-4 w-4" /> {t("social.ai_plan")}
      </Button>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            {step === "brief" ? t("social.ai_post_planner") : t("social.review_generated_posts")}
          </DialogTitle>
          <DialogDescription>
            {step === "brief" ? t("social.planner_brief_hint") : t("social.planner_review_hint")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {error && (
            <div className="text-destructive bg-destructive/10 flex items-start gap-2 rounded-lg px-4 py-3 text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === "brief" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>
                  {t("social.campaign_topic")} <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  value={brief.topic}
                  onChange={(e) => setBrief((p) => ({ ...p, topic: e.target.value }))}
                  rows={3}
                  maxLength={500}
                  placeholder={t("social.campaign_topic_placeholder")}
                />
                <p className="text-muted-foreground text-right text-xs">{brief.topic.length}/500</p>
              </div>

              <div className="space-y-2">
                <Label>
                  {t("social.campaign_goal")}{" "}
                  <span className="text-muted-foreground font-normal">({t("common.optional")})</span>
                </Label>
                <Input
                  value={brief.campaign_goal}
                  onChange={(e) => setBrief((p) => ({ ...p, campaign_goal: e.target.value }))}
                  maxLength={200}
                  placeholder={t("social.campaign_goal_placeholder")}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("social.tone")}</Label>
                  <Select
                    value={brief.tone}
                    onValueChange={(v) => setBrief((p) => ({ ...p, tone: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TONES.map((tone) => (
                        <SelectItem key={tone.value} value={tone.value}>
                          {t(tone.labelKey)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("social.number_of_posts")}</Label>
                  <Input
                    type="number"
                    min={3}
                    max={14}
                    value={brief.post_count}
                    onChange={(e) =>
                      setBrief((p) => ({
                        ...p,
                        post_count: Math.max(3, Math.min(14, parseInt(e.target.value) || 7)),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>
                    {t("social.start_date")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={brief.start_date}
                    min={today}
                    onChange={(e) => setBrief((p) => ({ ...p, start_date: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    {t("social.end_date")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={brief.end_date}
                    min={brief.start_date ? addDays(brief.start_date, 1) : today}
                    onChange={(e) => setBrief((p) => ({ ...p, end_date: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("social.timezone")}</Label>
                <TimezonePicker value={timezone} onChange={setTimezone} />
              </div>

              <div className="space-y-2">
                <Label>
                  {t("social.target_accounts")} <span className="text-destructive">*</span>
                </Label>
                {accounts.length === 0 ? (
                  <p className="text-muted-foreground text-sm">{t("social.no_connected_accounts")}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((a) => {
                      const on = brief.target_accounts.includes(a.id)
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => toggleAccount(a.id)}
                          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                            on
                              ? "border-transparent bg-primary text-primary-foreground"
                              : "hover:border-primary/50"
                          }`}
                        >
                          <SocialBrandIcon network={a.network} className="h-3.5 w-3.5" />
                          {a.name ?? NETWORK_LABELS[a.network as SocialNetwork] ?? a.network}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === "review" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground text-sm">
                  {t("social.posts_selected", { count: approvedCount, total: posts.length })}
                </p>
                <Button type="button" variant="ghost" size="sm" onClick={toggleAll}>
                  {approvedCount === posts.length ? t("social.deselect_all") : t("social.select_all")}
                </Button>
              </div>

              {posts.map((post, i) => {
                const overLimit = post.body.length > minLimit
                return (
                  <div
                    key={i}
                    className={`space-y-3 rounded-xl border p-4 transition ${
                      post.approved ? "border-primary/60" : "opacity-60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        className="mt-1"
                        checked={post.approved}
                        onCheckedChange={(v) => updatePost(i, { approved: v === true })}
                      />
                      <div className="flex-1 space-y-3">
                        <Input
                          value={post.title}
                          onChange={(e) => updatePost(i, { title: e.target.value })}
                          placeholder={t("social.post_title_optional")}
                          maxLength={256}
                        />
                        <div className="space-y-1">
                          <Textarea
                            value={post.body}
                            onChange={(e) => updatePost(i, { body: e.target.value })}
                            rows={4}
                            maxLength={5000}
                            className={overLimit ? "border-destructive" : ""}
                          />
                          <p
                            className={`text-right text-xs ${
                              overLimit ? "text-destructive" : "text-muted-foreground"
                            }`}
                          >
                            {post.body.length}/{minLimit}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <Label className="flex items-center gap-1 text-xs">
                            <Calendar className="h-3 w-3" /> {t("social.scheduled_time")}
                          </Label>
                          <Input
                            type="datetime-local"
                            value={post.scheduled_at_local}
                            onChange={(e) => updatePost(i, { scheduled_at_local: e.target.value })}
                          />
                        </div>
                        {post.rationale && (
                          <p className="text-muted-foreground text-xs italic">{post.rationale}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-4">
          {step === "brief" ? (
            <Button
              type="button"
              onClick={generate}
              disabled={
                loading ||
                !brief.topic.trim() ||
                !brief.start_date ||
                !brief.end_date ||
                brief.target_accounts.length === 0
              }
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {loading ? t("social.generating_plan") : t("social.generate_plan")}
            </Button>
          ) : (
            <div className="flex w-full items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep("brief")
                  setError("")
                }}
                disabled={loading}
              >
                <ChevronLeft className="mr-1 h-4 w-4" /> {t("common.back")}
              </Button>
              <Button type="button" onClick={schedule} disabled={loading || approvedCount === 0}>
                {loading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Calendar className="mr-2 h-4 w-4" />
                )}
                {loading
                  ? t("social.scheduling")
                  : approvedCount === 1
                    ? t("social.schedule_n_posts", { count: approvedCount })
                    : t("social.schedule_n_posts_plural", { count: approvedCount })}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
