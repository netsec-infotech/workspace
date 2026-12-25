"use client"

/* eslint-disable @next/next/no-img-element -- remote, user-supplied media URLs */

import { useState, useCallback } from "react"
import Link from "next/link"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus,
  Pencil,
  Trash2,
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  Share2,
  Ban,
  Eye,
  ExternalLink,
  Image as ImageIcon,
  X,
  Calendar,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { AiPlannerModal } from "@/components/social/ai-planner-modal"
import { AccountPill } from "@/components/social/account-pill"
import type { ComposerAccount } from "@/components/social/composer-form"
import { SOCIAL_NETWORKS, NETWORK_LABELS } from "@/components/social/networks"
import { formatInTz } from "@/modules/social/tz"

export interface PublishResultRow {
  status: string
  post_id?: string | null
  error?: string | null
}

export interface SocialPostRow {
  id: number
  title: string | null
  body: string
  status: string
  scheduled_at: string | null
  published_at: string | null
  created_at: string
  timezone: string | null
  media_urls: string[]
  target_accounts: number[]
  publish_results: Record<string, PublishResultRow> | null
  post_url: string | null
}

// labelKey resolved with t() at render time (Posts/Index.jsx STATUS_META).
const STATUS_META: Record<
  string,
  { labelKey: string; variant: "default" | "secondary" | "destructive" | "outline"; Icon: typeof Clock }
> = {
  draft: { labelKey: "social.status_draft", variant: "secondary", Icon: Pencil },
  scheduled: { labelKey: "social.status_scheduled", variant: "outline", Icon: Clock },
  publishing: { labelKey: "social.status_publishing", variant: "outline", Icon: Send },
  published: { labelKey: "social.status_published", variant: "default", Icon: CheckCircle2 },
  failed: { labelKey: "social.status_failed", variant: "destructive", Icon: XCircle },
}

const ALL = "__all__"

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const meta = STATUS_META[status] ?? { labelKey: null, variant: "secondary" as const, Icon: Clock }
  const Icon = meta.Icon
  return (
    <Badge variant={meta.variant} className="gap-1">
      <Icon className="h-3 w-3" /> {meta.labelKey ? t(meta.labelKey) : status}
    </Badge>
  )
}

const canEdit = (s: string) => ["draft", "scheduled", "failed"].includes(s)
const canDelete = (s: string) => ["draft", "scheduled", "failed"].includes(s)
const canPublish = (s: string) => ["draft", "scheduled", "failed"].includes(s)

type AccountMap = Record<number, ComposerAccount>

/** Full post view — port of Posts/Index.jsx PostDetailModal. */
function PostDetailDialog({
  post,
  accountMap,
  userTz,
  onClose,
}: {
  post: SocialPostRow | null
  accountMap: AccountMap
  userTz: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dateField = post?.published_at ?? post?.scheduled_at ?? null
  const tz = post?.timezone || userTz
  const media = post?.media_urls ?? []
  const results = post?.publish_results ? Object.entries(post.publish_results) : []

  return (
    <Dialog open={!!post} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        {post && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <StatusBadge status={post.status} />
                {dateField && (
                  <span className="text-muted-foreground flex items-center gap-1 text-xs font-normal">
                    <Calendar className="h-3 w-3" /> {formatInTz(dateField, tz)}
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="sr-only">{t("social.post_details")}</DialogDescription>
            </DialogHeader>

            <div className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1">
              {post.title && <h3 className="text-base font-semibold">{post.title}</h3>}
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.body}</p>

              {media.length > 0 && (
                <div className={`grid gap-2 ${media.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                  {media.map((url, i) => (
                    <img key={i} src={url} alt="" className="max-h-48 w-full rounded-lg object-cover" />
                  ))}
                </div>
              )}

              {post.target_accounts.length > 0 && (
                <div>
                  <p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wider uppercase">
                    {t("social.posted_to")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {post.target_accounts.map((id) => {
                      const acct = accountMap[id]
                      return acct ? (
                        <AccountPill
                          key={id}
                          network={acct.network}
                          name={acct.name}
                          pictureUrl={acct.picture_url}
                        />
                      ) : null
                    })}
                  </div>
                </div>
              )}

              {results.length > 0 && (
                <div>
                  <p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wider uppercase">
                    {t("social.publish_results")}
                  </p>
                  <div className="space-y-1.5">
                    {results.map(([accountId, result]) => {
                      const acct = accountMap[Number(accountId)]
                      const ok = result.status === "published"
                      return (
                        <div
                          key={accountId}
                          className="bg-muted/60 flex items-start justify-between gap-3 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="text-muted-foreground">
                              {acct?.name ?? t("social.account_number", { id: accountId })}
                            </span>
                            {!ok && result.error && (
                              <p className="text-destructive mt-0.5 break-words">{result.error}</p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 font-medium ${ok ? "text-green-600" : "text-destructive"}`}
                          >
                            {ok ? t("social.result_published") : t("social.result_failed")}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="flex-row items-center justify-between gap-2 border-t pt-3 sm:justify-between">
              <div>
                {post.post_url && (
                  <Button variant="link" size="sm" className="px-0" asChild>
                    <a href={post.post_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="mr-1.5 h-4 w-4" /> {t("social.view_on_platform")}
                    </a>
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canEdit(post.status) && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/app/social/posts/${post.id}/edit`}>
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> {t("common.edit")}
                    </Link>
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={onClose}>
                  {t("common.close")}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function PostsClient({
  posts,
  accounts,
  total,
  page,
  lastPage,
  filters,
  userTimezone,
}: {
  posts: SocialPostRow[]
  accounts: ComposerAccount[]
  total: number
  page: number
  lastPage: number
  filters: { status?: string; network?: string }
  userTimezone?: string | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const userTz = userTimezone || browserTz()
  const [deleteTarget, setDeleteTarget] = useState<SocialPostRow | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<
    { kind: "publish" | "cancel"; post: SocialPostRow } | null
  >(null)
  const [detailPost, setDetailPost] = useState<SocialPostRow | null>(null)
  const [actioning, setActioning] = useState<{ id: number; kind: string } | null>(null)

  const accountMap: AccountMap = Object.fromEntries(accounts.map((a) => [a.id, a]))

  const pushParams = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString())
      mutate(next)
      const qs = next.toString()
      router.push(qs ? `${pathname}?${qs}` : pathname)
    },
    [params, pathname, router]
  )

  function changeFilter(key: string, value: string) {
    pushParams((p) => {
      if (value && value !== ALL) p.set(key, value)
      else p.delete(key)
      p.delete("page")
    })
  }

  function clearFilters() {
    router.push(pathname)
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
  }

  async function publishNow(post: SocialPostRow) {
    setActioning({ id: post.id, kind: "publish" })
    const res = await fetch(`/api/app/social/posts/${post.id}/publish`, { method: "POST" })
    setActioning(null)
    if (res.ok) {
      // The worker does the network work — the post is only queued here.
      toast.success(t("social.post_queued_now"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("social.publish_failed"))
    }
  }

  async function cancelSchedule(post: SocialPostRow) {
    setActioning({ id: post.id, kind: "cancel" })
    const res = await fetch(`/api/app/social/posts/${post.id}/cancel`, { method: "POST" })
    setActioning(null)
    if (res.ok) {
      toast.success(t("social.schedule_cancelled"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("social.cancel_failed"))
    }
  }

  async function deletePost() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/social/posts/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("social.post_deleted"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("social.delete_failed"))
    }
    setDeleteTarget(null)
  }

  const hasFilters = !!(filters.status || filters.network)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("social.posts_title")}
        description={t("social.posts_subtitle")}
      >
        <AiPlannerModal
          accounts={accounts}
          userTimezone={userTz}
          onScheduled={() => router.refresh()}
        />
        <Button asChild>
          <Link href="/app/social/composer">
            <Plus className="mr-2 h-4 w-4" /> {t("social.new_post")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="social-posts" />

      <div className="bg-card flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
        <span className="text-muted-foreground shrink-0 text-xs font-semibold tracking-wider uppercase">
          {t("social.filter_by")}
        </span>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Select value={filters.status ?? ALL} onValueChange={(v) => changeFilter("status", v)}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder={t("social.status_all")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("social.status_all")}</SelectItem>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {t(v.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.network ?? ALL} onValueChange={(v) => changeFilter("network", v)}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder={t("social.all_platforms")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("social.all_platforms")}</SelectItem>
              {SOCIAL_NETWORKS.map((n) => (
                <SelectItem key={n} value={n}>
                  {NETWORK_LABELS[n]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={clearFilters}>
              <X className="mr-1 h-3.5 w-3.5" /> {t("social.clear")}
            </Button>
          )}
        </div>
        <span className="text-muted-foreground shrink-0 text-xs">
          {total === 1
            ? t("social.post_count", { count: total })
            : t("social.post_count_plural", { count: total })}
        </span>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          icon={Share2}
          title={t("social.no_posts_title")}
          description={t("social.no_posts_description")}
          action={
            <Button asChild>
              <Link href="/app/social/composer">
                <Plus className="mr-2 h-4 w-4" /> {t("social.new_post")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {posts.map((post) => {
            const dateField = post.published_at ?? post.scheduled_at
            const tz = post.timezone || userTz
            const busy = actioning?.id === post.id ? actioning.kind : null
            return (
              <Card key={post.id} className="flex flex-col gap-0 overflow-hidden py-0">
                {post.media_urls.length > 0 ? (
                  <div className="bg-muted relative h-40 shrink-0">
                    <img src={post.media_urls[0]} alt="" className="h-full w-full object-cover" />
                    {post.media_urls.length > 1 && (
                      <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
                        <ImageIcon className="h-3 w-3" /> {post.media_urls.length}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="bg-primary/70 h-1.5 shrink-0" />
                )}

                <CardContent className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={post.status} />
                    {dateField && (
                      <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
                        <Clock className="h-3 w-3 shrink-0" /> {formatInTz(dateField, tz)}
                      </span>
                    )}
                  </div>

                  <div className="min-h-0 flex-1">
                    {post.title && (
                      <p className="mb-1 truncate text-sm font-semibold">{post.title}</p>
                    )}
                    <p className="text-muted-foreground line-clamp-3 text-xs leading-relaxed">
                      {post.body}
                    </p>
                  </div>

                  {post.target_accounts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {post.target_accounts.slice(0, 3).map((id) => {
                        const acct = accountMap[id]
                        return acct ? (
                          <AccountPill
                            key={id}
                            network={acct.network}
                            name={acct.name}
                            pictureUrl={acct.picture_url}
                          />
                        ) : null
                      })}
                      {post.target_accounts.length > 3 && (
                        <span className="text-muted-foreground text-[11px]">
                          {t("social.more_count", { count: post.target_accounts.length - 3 })}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 border-t pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs"
                      onClick={() => setDetailPost(post)}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" /> {t("social.details")}
                    </Button>
                    {canEdit(post.status) && (
                      <Button variant="outline" size="sm" className="flex-1 text-xs" asChild>
                        <Link href={`/app/social/posts/${post.id}/edit`}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" /> {t("common.edit")}
                        </Link>
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canPublish(post.status) && (
                      <Button
                        size="sm"
                        className="h-7 text-[11px]"
                        disabled={busy === "publish"}
                        onClick={() => setConfirmTarget({ kind: "publish", post })}
                      >
                        {busy === "publish" ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <Zap className="mr-1 h-3 w-3" />
                        )}
                        {busy === "publish" ? t("social.publishing") : t("social.publish_now")}
                      </Button>
                    )}
                    {post.status === "scheduled" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 border-amber-300 text-[11px] text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-900/20"
                        disabled={busy === "cancel"}
                        onClick={() => setConfirmTarget({ kind: "cancel", post })}
                      >
                        <Ban className="mr-1 h-3 w-3" />
                        {busy === "cancel" ? t("social.cancelling") : t("social.cancel_schedule")}
                      </Button>
                    )}
                    {post.post_url && (
                      <Button variant="outline" size="sm" className="h-7 text-[11px]" asChild>
                        <a href={post.post_url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-1 h-3 w-3" /> {t("social.view")}
                        </a>
                      </Button>
                    )}
                    {canDelete(post.status) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive ml-auto h-7 w-7"
                        title={t("common.delete")}
                        onClick={() => setDeleteTarget(post)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            {t("pagination.page_of", { current: page, last: lastPage })}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
              {t("common.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= lastPage}
              onClick={() => goToPage(page + 1)}
            >
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}

      <PostDetailDialog
        post={detailPost}
        accountMap={accountMap}
        userTz={userTz}
        onClose={() => setDetailPost(null)}
      />

      {/* confirm() before publish-now / cancel (Posts/Index.jsx PostCard.action) */}
      <AlertDialog open={!!confirmTarget} onOpenChange={(v) => !v && setConfirmTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmTarget?.kind === "publish"
                ? t("social.confirm_publish_now")
                : t("social.confirm_cancel_schedule")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTarget?.kind === "publish"
                ? t("social.confirm_publish_now_description")
                : t("social.confirm_cancel_schedule_description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = confirmTarget
                setConfirmTarget(null)
                if (!target) return
                if (target.kind === "publish") void publishNow(target.post)
                else void cancelSchedule(target.post)
              }}
            >
              {confirmTarget?.kind === "publish" ? t("social.publish_now") : t("social.cancel_schedule")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("social.confirm_delete_post")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("social.confirm_delete_post_description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={deletePost}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
