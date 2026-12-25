"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Plus,
  Trash2,
  FileText,
  RefreshCw,
  Loader2,
  Search,
  Phone,
  Pencil,
  CheckCircle,
  XCircle,
  Clock,
  PauseCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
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
import { TemplatePreview, type TemplatePreviewComponent } from "@/components/whatsapp/template-preview"

/**
 * Template index — port of Pages/Whatsapp/Templates/Index.jsx: search, status
 * tabs, phone-number filter, per-card preview, rejection reason, edit link,
 * delete confirm, sync. Filters live in the URL so the RSC page applies them
 * (WhatsappTemplateController@index).
 */

export interface IndexTemplate {
  id: number
  name: string
  language: string
  category: string
  status: string
  rejection_reason: string | null
  components: TemplatePreviewComponent[]
}

export interface IndexPhoneNumber {
  phone_number_id: string
  display_phone: string | null
  verified_name: string | null
  waba_id: string | null
}

export interface IndexFilters {
  status: string
  search: string
  phone_number_id: string
}

const STATUS_CONFIG: Record<string, { className: string; icon: React.ReactNode; label: string }> = {
  APPROVED: {
    className: "bg-green-500/15 text-green-700 dark:text-green-300",
    icon: <CheckCircle className="h-3 w-3" />,
    label: "Approved",
  },
  REJECTED: {
    className: "bg-red-500/15 text-red-700 dark:text-red-300",
    icon: <XCircle className="h-3 w-3" />,
    label: "Rejected",
  },
  PENDING: {
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    icon: <Clock className="h-3 w-3" />,
    label: "Pending",
  },
  PAUSED: {
    className: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
    icon: <PauseCircle className="h-3 w-3" />,
    label: "Paused",
  },
}
const STATUS_TABS = [null, "APPROVED", "PENDING", "REJECTED", "PAUSED"] as const

export function TemplatesClient({
  templates,
  phoneNumbers = [],
  filters,
}: {
  templates: IndexTemplate[]
  phoneNumbers?: IndexPhoneNumber[]
  filters: IndexFilters
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [syncing, setSyncing] = useState(false)
  const [search, setSearch] = useState(filters.search)
  const [deleteTarget, setDeleteTarget] = useState<IndexTemplate | null>(null)
  const [deleting, setDeleting] = useState(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  function applyFilters(patch: Partial<IndexFilters>) {
    const next = { ...filters, ...patch }
    if (patch.search !== undefined) setSearch(patch.search)
    const qs = new URLSearchParams()
    if (next.status) qs.set("status", next.status)
    if (next.search) qs.set("search", next.search)
    if (next.phone_number_id) qs.set("phone_number_id", next.phone_number_id)
    const query = qs.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  function onSearch(value: string) {
    setSearch(value)
    if (debounce.current) clearTimeout(debounce.current)
    debounce.current = setTimeout(() => applyFilters({ search: value }), 400)
  }

  async function syncFromMeta() {
    setSyncing(true)
    try {
      const res = await fetch("/api/app/whatsapp/templates/sync", { method: "POST" })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(b?.message || "Could not sync templates from Meta.")
        return
      }
      toast.success(b?.message || "Templates synced from Meta.")
      router.refresh()
    } finally {
      setSyncing(false)
    }
  }

  async function remove() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/app/whatsapp/templates/${deleteTarget.id}`, { method: "DELETE" })
      const b = res.status === 204 ? {} : await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(b?.message || "Could not delete the template.")
        return
      }
      // 200 + warning: removed locally but Meta reported a problem.
      if (b?.warning) toast.warning(b.warning, { duration: 10_000 })
      else toast.success(`Deleted "${deleteTarget.name}".`)
      setDeleteTarget(null)
      router.refresh()
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(filters.status || filters.search || filters.phone_number_id)

  return (
    <div className="space-y-6">
      <PageHeader title="Message templates" description="WhatsApp templates for notifications and campaigns.">
        <Button variant="outline" onClick={syncFromMeta} disabled={syncing}>
          {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Sync from Meta
        </Button>
        <Button asChild>
          <Link href="/app/whatsapp/templates/create">
            <Plus className="mr-2 h-4 w-4" /> New template
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="whatsapp-templates" />

      {/* Search + phone filter */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-48 flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search templates…"
            className="pl-9"
            aria-label="Search templates"
          />
        </div>
        {phoneNumbers.length > 0 && (
          <Select
            value={filters.phone_number_id || "all"}
            onValueChange={(v) => applyFilters({ phone_number_id: v === "all" ? "" : v })}
          >
            <SelectTrigger className="min-w-48" aria-label="Filter by phone number">
              <Phone className="text-muted-foreground mr-1 h-4 w-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All phone numbers</SelectItem>
              {phoneNumbers.map((p) => (
                <SelectItem key={p.phone_number_id} value={p.phone_number_id}>
                  {p.display_phone ?? p.phone_number_id}
                  {p.verified_name ? ` · ${p.verified_name}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((s) => {
          const active = (filters.status || null) === s
          return (
            <Button
              key={s ?? "all"}
              type="button"
              size="sm"
              variant={active ? "default" : "secondary"}
              className="h-8 rounded-full px-3 text-xs"
              aria-pressed={active}
              onClick={() => applyFilters({ status: s ?? "" })}
            >
              {s ? STATUS_CONFIG[s].label : "All"}
            </Button>
          )
        })}
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={hasFilters ? "No templates match" : "No templates yet"}
          description={
            hasFilters
              ? "Try a different search or status."
              : "Create a template to send template messages and campaigns, or sync the ones already approved in Meta."
          }
          action={
            hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => applyFilters({ status: "", search: "", phone_number_id: "" })}
              >
                Clear filters
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" asChild>
                  <Link href="/app/whatsapp/templates/create">
                    <Plus className="mr-2 h-4 w-4" /> New template
                  </Link>
                </Button>
                <Button size="sm" variant="outline" onClick={syncFromMeta} disabled={syncing}>
                  Sync from Meta
                </Button>
              </div>
            )
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => {
            const sc = STATUS_CONFIG[tpl.status] ?? STATUS_CONFIG.PENDING
            return (
              <div key={tpl.id} className="bg-card shadow-soft flex flex-col space-y-3 rounded-xl border p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-sm font-medium break-all">{tpl.name}</span>
                  <Badge variant="secondary" className={`shrink-0 gap-1 ${sc.className}`}>
                    {sc.icon} {sc.label}
                  </Badge>
                </div>
                <div className="text-muted-foreground flex gap-2 text-xs">
                  <span>{tpl.category}</span>
                  <span>·</span>
                  <span>{tpl.language}</span>
                </div>

                <TemplatePreview components={tpl.components} />

                {tpl.rejection_reason && (
                  <p className="text-xs text-red-600 dark:text-red-400">{tpl.rejection_reason}</p>
                )}

                <div className="mt-auto flex gap-2 border-t pt-3">
                  <Button variant="outline" size="sm" className="flex-1" asChild>
                    <Link href={`/app/whatsapp/templates/${tpl.id}/edit`}>
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive"
                    onClick={() => setDeleteTarget(tpl)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && !deleting && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The template is deleted from Meta as well as from this workspace. Campaigns and
              automations that use it will fail to send. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void remove() }} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
