"use client"

import { useState, useTransition, useCallback, useEffect } from "react"
import Link from "next/link"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { format } from "date-fns"
import { toast } from "sonner"
import {
  Search,
  MapPin,
  UserPlus,
  Trash2,
  Star,
  X,
  Columns3,
  CheckCircle2,
  MoreHorizontal,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { ScoreBadge } from "./lead-badges"

type JobStatus = "pending" | "running" | "done" | "failed"
type ScoreBand = "hot" | "warm" | "cold"

export interface LeadRow {
  id: number
  name: string | null
  phone: string | null
  email: string | null
  website: string | null
  address: string | null
  city: string | null
  country: string | null
  category: string | null
  rating: number | null
  review_count: number
  score: number | null
  score_band: ScoreBand | null
  pushed_to_contacts: boolean
  created_at: string
}

export interface JobRow {
  id: number
  keyword: string
  location: string
  radius_meters: number
  status: JobStatus
  leads_found: number
  error: string | null
  created_at: string
}

/** Leads/Index.jsx polls every 5 s while a search is queued or running. */
const POLL_MS = 5000
/** Queued for more than two minutes almost always means no worker is consuming the `leads` queue. */
const STUCK_AFTER_MS = 2 * 60 * 1000

const JOB_STATUS_VARIANT: Record<JobStatus, string> = {
  pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  running: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  done: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  failed: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
}

/** Label keys per job status — Index.jsx resolves leads.job_status_<status>. */
const JOB_STATUS_KEYS: Record<JobStatus, string> = {
  pending: "leads.job_status_pending",
  running: "leads.job_status_running",
  done: "leads.job_status_done",
  failed: "leads.job_status_failed",
}

const RADIUS_OPTIONS = [500, 1000, 2500, 5000, 10000, 25000, 50000]

export function LeadsClient({
  leads,
  jobs,
  total,
  page,
  lastPage,
  filters,
}: {
  leads: LeadRow[]
  jobs: JobRow[]
  total: number
  page: number
  perPage: number
  lastPage: number
  filters: { search?: string }
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const [search, setSearch] = useState(filters.search ?? "")
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [scrapeOpen, setScrapeOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<LeadRow | null>(null)
  const [busy, setBusy] = useState(false)

  // Scrape form state
  const [keyword, setKeyword] = useState("")
  const [location, setLocation] = useState("")
  const [radius, setRadius] = useState("5000")

  // A search runs on the queue. Poll while one is queued/running so the row
  // flips to done/failed (and the leads table fills) without a manual refresh.
  const hasActiveJob = jobs.some((j) => j.status === "pending" || j.status === "running")
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!hasActiveJob) return undefined
    const id = setInterval(() => {
      setNow(Date.now())
      router.refresh()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [hasActiveJob, router])

  const isStuckInQueue = (job: JobRow) =>
    job.status === "pending" && now - new Date(job.created_at).getTime() > STUCK_AFTER_MS

  const pushParams = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString())
      mutate(next)
      startTransition(() => router.push(`${pathname}?${next.toString()}`))
    },
    [params, pathname, router]
  )

  function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    pushParams((p) => {
      if (search) p.set("search", search)
      else p.delete("search")
      p.delete("page")
    })
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
    setSelected(new Set())
  }

  const allSelected = leads.length > 0 && leads.every((l) => selected.has(l.id))
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(leads.map((l) => l.id)))
  }
  function toggleOne(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function runScrape(e: React.FormEvent) {
    e.preventDefault()
    if (!keyword.trim() || !location.trim()) return
    const radiusMeters = Number.parseInt(radius, 10)
    if (!Number.isInteger(radiusMeters) || radiusMeters < 100 || radiusMeters > 50000) {
      toast.error(t("leads.radius_range_error"))
      return
    }
    setBusy(true)
    const res = await fetch("/api/app/leads/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword, location, radius_meters: radiusMeters }),
    })
    setBusy(false)
    if (res.ok) {
      // The job is only QUEUED here — LeadController@scrape's flash message.
      toast.success(t("leads.scrape_started"))
      setScrapeOpen(false)
      setKeyword("")
      setLocation("")
      setRadius("5000")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.scrape_failed"))
    }
  }

  async function pushOne(lead: LeadRow) {
    setBusy(true)
    const res = await fetch(`/api/app/leads/${lead.id}/push`, { method: "POST" })
    setBusy(false)
    if (res.ok) {
      const b = await res.json().catch(() => ({}))
      if (b?.pushed > 0) toast.success(t("leads.pushed_one"))
      else if (b?.already_pushed > 0) toast.info(t("leads.already_pushed_info"))
      else toast.error(t("leads.push_no_contact_details"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.push_failed"))
    }
  }

  async function pushBulk() {
    setBusy(true)
    const res = await fetch("/api/app/leads/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...selected] }),
    })
    setBusy(false)
    if (res.ok) {
      const b = await res.json()
      const notes = [
        b.already_pushed > 0 ? t("leads.push_bulk_already", { count: b.already_pushed }) : null,
        b.skipped > 0 ? t("leads.push_bulk_no_contact", { count: b.skipped }) : null,
      ].filter(Boolean)
      const message = `${t("leads.push_bulk_result", { count: b.pushed })}${notes.length ? ` ${t("leads.push_bulk_skipped", { notes: notes.join(", ") })}` : ""}`
      if (b.pushed > 0) toast.success(message)
      else toast.info(message)
      setSelected(new Set())
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.push_bulk_failed"))
    }
  }

  async function deleteOne(lead: LeadRow) {
    const res = await fetch(`/api/app/leads/${lead.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("leads.deleted"))
      setSelected((prev) => {
        const next = new Set(prev)
        next.delete(lead.id)
        return next
      })
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.delete_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("leads.title")}
        description={t("leads.subtitle")}
      >
        <Button variant="outline" asChild>
          <Link href="/app/leads/pipeline">
            <Columns3 className="mr-2 h-4 w-4" /> {t("leads.view_pipeline")}
          </Link>
        </Button>
        <Button onClick={() => setScrapeOpen(true)}>
          <Search className="mr-2 h-4 w-4" /> {t("leads.new_search")}
        </Button>
      </PageHeader>

      <PageOverview feature="leads" />

      {jobs.length > 0 && (
        <div className="rounded-lg border p-4">
          <p className="text-muted-foreground mb-3 text-xs font-semibold uppercase tracking-wider">
            {t("leads.recent_searches")}
          </p>
          <div className="space-y-2">
            {jobs.map((job) => (
              <div key={job.id} className="text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">
                    {t("leads.keyword_in_location", { keyword: job.keyword, location: job.location })}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${JOB_STATUS_VARIANT[job.status]}`}
                  >
                    {t(JOB_STATUS_KEYS[job.status])}
                  </span>
                  {job.leads_found > 0 && (
                    <span className="text-muted-foreground text-xs">
                      {t("leads.found_count", { count: job.leads_found })}
                    </span>
                  )}
                  <span className="text-muted-foreground ml-auto text-xs">
                    {format(new Date(job.created_at), "MMM d, HH:mm")}
                  </span>
                </div>
                {job.status === "failed" && job.error && (
                  <p className="mt-0.5 text-xs break-words text-red-600 dark:text-red-400">
                    {job.error}
                  </p>
                )}
                {isStuckInQueue(job) && (
                  <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                    {t("leads.job_pending_hint")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={submitSearch} className="relative max-w-md">
        <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("leads.search_placeholder")}
          className="pl-9"
        />
      </form>

      {selected.size > 0 && (
        <div className="bg-muted flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2 text-sm">
          <span>{t("leads.selected_count", { count: selected.size })}</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              <X className="mr-1 h-4 w-4" /> {t("leads.clear_selection")}
            </Button>
            <Button size="sm" disabled={busy} onClick={pushBulk}>
              <UserPlus className="mr-1 h-4 w-4" /> {t("leads.push_to_contacts")}
            </Button>
          </div>
        </div>
      )}

      {leads.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={t("leads.no_leads_title")}
          description={t("leads.no_leads_description")}
          action={
            <Button onClick={() => setScrapeOpen(true)}>
              <Search className="mr-2 h-4 w-4" /> {t("leads.new_search")}
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleAll}
                    aria-label={t("leads.select_all")}
                  />
                </TableHead>
                <TableHead>{t("leads.col_business")}</TableHead>
                <TableHead>{t("leads.col_phone")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("leads.col_category")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("leads.col_rating")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("leads.col_city")}</TableHead>
                <TableHead>{t("leads.col_score")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {leads.map((lead) => {
                return (
                  <TableRow
                    key={lead.id}
                    data-state={selected.has(lead.id) ? "selected" : undefined}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selected.has(lead.id)}
                        onCheckedChange={() => toggleOne(lead.id)}
                        aria-label={t("leads.select_row")}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start gap-2">
                        <MapPin className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{lead.name ?? "—"}</span>
                            {lead.pushed_to_contacts && (
                              <span
                                className="inline-flex items-center text-green-700 dark:text-green-400"
                                title={t("leads.activity_pushed_to_contacts")}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                          {lead.address && (
                            <p className="text-muted-foreground max-w-xs truncate text-xs">
                              {lead.address}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{lead.phone ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell text-xs">
                      {lead.category ?? "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {lead.rating != null ? (
                        <span className="inline-flex items-center gap-1">
                          {lead.rating.toFixed(1)}
                          <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-600 dark:text-yellow-400" />
                          <span className="text-muted-foreground text-xs">
                            ({lead.review_count})
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden lg:table-cell text-sm">
                      {lead.city ?? "—"}
                    </TableCell>
                    <TableCell>
                      {lead.score_band ? (
                        <ScoreBadge band={lead.score_band} score={lead.score} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            disabled={busy || lead.pushed_to_contacts}
                            onClick={() => pushOne(lead)}
                          >
                            <UserPlus className="mr-2 h-4 w-4" />
                            {lead.pushed_to_contacts ? t("leads.already_pushed") : t("leads.push_to_contacts")}
                          </DropdownMenuItem>
                          {lead.website && /^https?:\/\//i.test(lead.website) && (
                            <DropdownMenuItem asChild>
                              <a href={lead.website} target="_blank" rel="noreferrer">
                                <ExternalLink className="mr-2 h-4 w-4" /> {t("leads.visit_website")}
                              </a>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => setDeleteTarget(lead)}
                          >
                            <Trash2 className="mr-2 h-4 w-4" /> {t("common.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            {t("pagination.page_of", { current: page, last: lastPage })} ·{" "}
            {t("leads.leads_count", { count: total })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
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

      {/* Scrape dialog */}
      <Dialog open={scrapeOpen} onOpenChange={setScrapeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("leads.search_businesses")}</DialogTitle>
            <DialogDescription>
              {t("leads.scrape_description")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={runScrape} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="lead-keyword">{t("leads.business_type_keyword")}</Label>
              <Input
                id="lead-keyword"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t("leads.keyword_placeholder")}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-location">{t("leads.city_location")}</Label>
              <Input
                id="lead-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t("leads.location_placeholder")}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-radius">{t("leads.radius_meters")}</Label>
              <Input
                id="lead-radius"
                type="number"
                min={100}
                max={50000}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {RADIUS_OPTIONS.map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={radius === String(r) ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    onClick={() => setRadius(String(r))}
                  >
                    {t("leads.radius_km", { value: r / 1000 })}
                  </Button>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScrapeOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                <Search className="mr-2 h-4 w-4" />
                {busy ? t("leads.queuing") : t("leads.start_scrape")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leads.confirm_delete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leads.confirm_delete_description", {
                name: deleteTarget?.name ?? t("leads.this_lead"),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && deleteOne(deleteTarget)}>
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
