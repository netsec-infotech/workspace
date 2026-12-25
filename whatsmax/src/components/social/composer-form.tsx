"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import Link from "next/link"
import { toast } from "sonner"
import { Send, Clock, Plus, Trash2, Loader2, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { Badge } from "@/components/ui/badge"
import { TimezonePicker } from "@/components/ui/timezone-picker"
import { MediaUpload } from "@/components/automation/media-upload"
import { AccountAvatar } from "@/components/social/account-pill"
import { PREVIEW_COMPONENTS } from "@/components/social/post-previews"
import { formatInTz, tzLocalToUtcIso, utcToTzLocal } from "@/modules/social/tz"
import {
  CHAR_LIMITS,
  NETWORK_LABELS,
  SocialBrandIcon,
  type SocialNetwork,
} from "@/components/social/networks"

export interface ComposerAccount {
  id: number
  network: string
  name: string | null
  picture_url: string | null
}

export interface ComposerPost {
  id: number
  title: string | null
  body: string
  media_urls: string[]
  target_accounts: number[]
  scheduled_at: string | null
  timezone: string | null
  status?: string
}

// Status badge labels (Posts/Index.jsx STATUS_META labelKey).
const STATUS_KEYS: Record<string, string> = {
  draft: "social.status_draft",
  scheduled: "social.status_scheduled",
  publishing: "social.status_publishing",
  published: "social.status_published",
  failed: "social.status_failed",
}

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

export function ComposerForm({
  accounts,
  post,
  userTimezone,
}: {
  accounts: ComposerAccount[]
  post?: ComposerPost
  /** The signed-in user's IANA zone (users.timezone). */
  userTimezone?: string | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const isEdit = !!post
  const [saving, setSaving] = useState(false)

  const [title, setTitle] = useState(post?.title ?? "")
  const [body, setBody] = useState(post?.body ?? "")
  const [mediaUrls, setMediaUrls] = useState<string[]>(
    post?.media_urls?.length ? post.media_urls : []
  )
  const [targets, setTargets] = useState<number[]>(post?.target_accounts ?? [])
  // The post's own zone wins on edit; otherwise the user's, then the browser's.
  const [timezone, setTimezone] = useState<string>(
    () => post?.timezone || userTimezone || browserTz()
  )
  // Wall-clock `datetime-local` value, always interpreted in `timezone`.
  const [scheduledAt, setScheduledAt] = useState<string>(() =>
    utcToTzLocal(post?.scheduled_at ?? null, post?.timezone || userTimezone || browserTz())
  )
  const scheduledUtc = scheduledAt ? tzLocalToUtcIso(scheduledAt, timezone) : null

  const [aiPrompt, setAiPrompt] = useState("")
  const [aiLoading, setAiLoading] = useState(false)

  const selected = accounts.filter((a) => targets.includes(a.id))
  const minCharLimit = useMemo(() => {
    if (selected.length === 0) return 5000
    return Math.min(...selected.map((a) => CHAR_LIMITS[a.network as SocialNetwork] ?? 5000))
  }, [selected])

  function toggleAccount(id: number) {
    setTargets((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function setMedia(i: number, value: string) {
    setMediaUrls((prev) => prev.map((u, j) => (j === i ? value : u)))
  }

  async function generateWithAI() {
    if (!aiPrompt.trim()) return
    setAiLoading(true)
    try {
      const res = await fetch("/api/app/social/posts/ai-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt, network: selected[0]?.network ?? null }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.body) {
        toast.error(json?.message || t("social.ai_generate_failed"))
        return
      }
      setBody(json.body)
      toast.success(t("social.ai_draft_generated"))
    } catch {
      toast.error(t("social.ai_request_failed"))
    } finally {
      setAiLoading(false)
    }
  }

  async function submit() {
    if (!body.trim()) return toast.error(t("social.body_required"))
    if (targets.length === 0) return toast.error(t("social.select_one_account"))

    setSaving(true)
    const payload = {
      title: title || null,
      body,
      media_urls: mediaUrls.filter((u) => u.trim() !== ""),
      target_accounts: targets,
      // Wall-clock value converted with the chosen zone (tzLocalToUtcIso).
      scheduled_at: scheduledUtc,
      timezone,
    }

    const res = await fetch(
      isEdit ? `/api/app/social/posts/${post!.id}` : "/api/app/social/posts",
      {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    )
    setSaving(false)

    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      const firstError =
        b?.errors && typeof b.errors === "object"
          ? (Object.values(b.errors)[0] as string[] | string)
          : null
      toast.error(
        (Array.isArray(firstError) ? firstError[0] : firstError) || b?.message || t("social.save_failed")
      )
      return
    }

    // Without a schedule a new post is only queued here — the worker publishes it.
    toast.success(
      isEdit
        ? t("social.post_updated")
        : scheduledAt
          ? t("social.post_scheduled")
          : t("social.post_queued")
    )
    router.push("/app/social/posts")
    router.refresh()
  }

  // An edit without a schedule is saved as a draft (SocialPostController@update).
  const submitLabel = scheduledAt
    ? isEdit
      ? saving
        ? t("social.saving")
        : t("social.save_and_schedule")
      : saving
        ? t("social.scheduling")
        : t("social.schedule")
    : isEdit
      ? saving
        ? t("social.saving")
        : t("social.save_as_draft")
      : saving
        ? t("social.publishing")
        : t("social.publish_now")
  const media = mediaUrls.filter((u) => u.trim() !== "")

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? t("social.edit_post_title") : t("social.composer_title")}
        description={isEdit ? t("social.edit_post_subtitle") : t("social.composer_subtitle")}
      >
        {isEdit && post?.status && (
          <Badge variant="secondary" className="capitalize">
            {t(STATUS_KEYS[post.status] ?? "social.post_fallback")}
          </Badge>
        )}
        <Button variant="outline" asChild>
          <Link href="/app/social/posts">{t("common.cancel")}</Link>
        </Button>
      </PageHeader>

      <PageOverview feature="social-composer" />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t("social.post_to")}</CardTitle>
            </CardHeader>
            <CardContent>
              {accounts.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t("social.no_accounts_connected")}{" "}
                  <Link href="/app/social/accounts" className="text-brand hover:underline">
                    {t("social.add_one")}
                  </Link>
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {accounts.map((a) => {
                    const on = targets.includes(a.id)
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAccount(a.id)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                          on
                            ? "border-transparent bg-primary text-primary-foreground"
                            : "hover:border-primary/50"
                        }`}
                      >
                        <AccountAvatar network={a.network} name={a.name} pictureUrl={a.picture_url} />
                        {a.name ?? NETWORK_LABELS[a.network as SocialNetwork] ?? a.network}
                      </button>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <Sparkles className="h-4 w-4" /> {t("social.ai_post_planner")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={t("social.ai_prompt_placeholder")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      generateWithAI()
                    }
                  }}
                />
                <Button
                  type="button"
                  onClick={generateWithAI}
                  disabled={aiLoading || !aiPrompt.trim()}
                >
                  {aiLoading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
                  )}
                  {aiLoading ? t("social.generating") : t("social.generate")}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-2">
                <Label>
                  {t("social.title_label")}{" "}
                  <span className="text-muted-foreground font-normal">({t("common.optional")})</span>
                </Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={256}
                  placeholder={t("social.title_placeholder")}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("social.post_content")}</Label>
                  <span
                    className={`text-xs ${body.length > minCharLimit ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {body.length} / {minCharLimit}
                  </span>
                </div>
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={6}
                  placeholder={t("social.body_placeholder")}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("social.media")}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setMediaUrls((p) => [...p, ""])}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" /> {t("social.add_media")}
                  </Button>
                </div>
                {mediaUrls.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    {t("social.no_media_hint")}
                  </p>
                ) : (
                  mediaUrls.map((url, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <MediaUpload
                          value={url}
                          onChange={(v) => setMedia(i, v)}
                          accept="image/*,video/*"
                          placeholder="https://cdn.example.com/image.jpg"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title={t("common.remove")}
                        onClick={() => setMediaUrls((p) => p.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> {t("social.schedule_optional")}
                </Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                  />
                  <TimezonePicker value={timezone} onChange={setTimezone} />
                </div>
                {scheduledUtc ? (
                  <p className="text-muted-foreground text-xs">
                    {t("social.publishes_at", { time: formatInTz(scheduledUtc, timezone) })}
                  </p>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    {isEdit ? t("social.leave_empty_draft") : t("social.leave_empty_publish")}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button onClick={submit} disabled={saving || !body.trim() || targets.length === 0}>
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  {submitLabel}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview */}
        <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          <p className="text-muted-foreground text-sm font-medium">
            {t("social.post_preview")}
            {selected.length > 0 && (
              <span className="ml-1 font-normal">
                (
                {selected.length === 1
                  ? t("social.network_count", { count: selected.length })
                  : t("social.network_count_plural", { count: selected.length })}
                )
              </span>
            )}
          </p>
          {selected.length === 0 ? (
            <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
              {t("social.preview_empty")}
            </div>
          ) : (
            selected.map((a) => {
              const Preview = PREVIEW_COMPONENTS[a.network]
              if (!Preview) return null
              return (
                <div key={a.id}>
                  <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
                    <SocialBrandIcon network={a.network} className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-muted-foreground truncate text-xs font-medium">
                      {NETWORK_LABELS[a.network as SocialNetwork] ?? a.network} · {a.name}
                    </span>
                  </div>
                  <Preview
                    body={body}
                    mediaUrls={media}
                    accountName={a.name}
                    pictureUrl={a.picture_url}
                  />
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
