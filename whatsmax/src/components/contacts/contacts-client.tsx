"use client"

import { useState, useTransition, useCallback } from "react"
import Link from "next/link"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import {
  Plus,
  Search,
  Upload,
  Download,
  MoreHorizontal,
  Trash2,
  Pencil,
  Eye,
  Users,
  X,
  Tag,
  Layers,
  Table2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
import { ContactFormDialog, type ContactLike } from "./contact-form-dialog"
import { BulkManageDialog } from "./bulk-manage-dialog"
import { useTranslation } from "react-i18next"

interface TagPivot {
  tag: { id: number; name: string; color: string }
}
export interface ContactRow extends ContactLike {
  id: number
  created_at: string
  avatar_url?: string | null
  tagPivots: TagPivot[]
}
interface SegmentOption {
  id: number
  name: string
}
interface TagOption {
  id: number
  name: string
}

const ALL_TAGS = "__all__"

function initials(c: ContactRow) {
  const a = c.first_name?.[0] ?? ""
  const b = c.last_name?.[0] ?? ""
  return (a + b || c.phone_e164?.slice(-2) || "?").toUpperCase()
}
function displayName(c: ContactRow, unknown: string) {
  const n = [c.first_name, c.last_name].filter(Boolean).join(" ")
  return n || c.phone_e164 || c.email || unknown
}

export function ContactsClient({
  contacts,
  total,
  page,
  lastPage,
  tags,
  segments,
  filters,
}: {
  contacts: ContactRow[]
  total: number
  page: number
  perPage: number
  lastPage: number
  tags: TagOption[]
  segments: SegmentOption[]
  filters: { search?: string; tag?: string; segment?: { id: number; name: string } }
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const [search, setSearch] = useState(filters.search ?? "")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ContactRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ContactRow | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkMode, setBulkMode] = useState<"tags" | "segments" | null>(null)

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

  function changeTag(value: string) {
    pushParams((p) => {
      if (value && value !== ALL_TAGS) p.set("tag", value)
      else p.delete("tag")
      p.delete("page")
    })
  }

  function goToPage(n: number) {
    pushParams((p) => p.set("page", String(n)))
    setSelected(new Set())
  }

  const allSelected = contacts.length > 0 && contacts.every((c) => selected.has(c.uuid))
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(contacts.map((c) => c.uuid)))
  }
  function toggleOne(uuid: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(uuid)) next.delete(uuid)
      else next.add(uuid)
      return next
    })
  }

  async function deleteOne(c: ContactRow) {
    const res = await fetch(`/api/app/contacts/${c.uuid}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("contacts_page.toast_deleted"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("contacts_page.toast_delete_failed"))
    }
    setDeleteTarget(null)
  }

  async function deleteBulk() {
    const res = await fetch("/api/app/contacts/bulk", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uuids: [...selected] }),
    })
    if (res.ok) {
      const b = await res.json()
      toast.success(t("contacts_page.toast_bulk_deleted", { count: b.deleted }))
      setSelected(new Set())
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("contacts_page.toast_bulk_delete_failed"))
    }
    setBulkDeleteOpen(false)
  }

  const exportHref = (() => {
    const p = new URLSearchParams()
    if (filters.search) p.set("search", filters.search)
    if (filters.tag) p.set("tag", filters.tag)
    if (filters.segment) p.set("segment", String(filters.segment.id))
    return `/api/app/contacts/export?${p.toString()}`
  })()

  // "Export selected" — the export route already honours ?uuids=a,b,c.
  const exportSelectedHref = `/api/app/contacts/export?uuids=${[...selected].join(",")}`

  return (
    <div className="space-y-6">
      <PageHeader title={t("contacts_page.title")} description={t("contacts_page.n_contacts_in_workspace", { count: total })}>
        <Button variant="outline" asChild>
          <Link href="/app/segments">
            <Layers className="mr-2 h-4 w-4" /> {t("contacts_page.segments")}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/app/contacts/bulk-import">
            <Table2 className="mr-2 h-4 w-4" /> {t("contacts_page.bulk_import")}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/app/contacts/import">
            <Upload className="mr-2 h-4 w-4" /> {t("contacts_page.import_csv")}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <a href={exportHref}>
            <Download className="mr-2 h-4 w-4" /> {t("contacts_page.export_csv")}
          </a>
        </Button>
        <Button
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> {t("contacts_page.add_contact")}
        </Button>
      </PageHeader>

      <PageOverview feature="contacts" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form onSubmit={submitSearch} className="relative flex-1">
          <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("contacts_page.search_placeholder")}
            className="pl-9"
          />
        </form>
        {filters.segment && (
          <Badge variant="secondary" className="gap-1 self-center py-1">
            <Layers className="h-3 w-3" /> {t("contacts_page.segment_filter", { name: filters.segment.name })}
            <button
              type="button"
              aria-label={t("contacts_page.clear_segment_filter")}
              className="ml-1"
              onClick={() =>
                pushParams((p) => {
                  p.delete("segment")
                  p.delete("page")
                })
              }
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        )}
        <Select value={filters.tag ?? ALL_TAGS} onValueChange={changeTag}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder={t("contacts_page.all_tags")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TAGS}>{t("contacts_page.all_tags")}</SelectItem>
            {tags.map((tag) => (
              <SelectItem key={tag.id} value={tag.name}>
                {tag.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selected.size > 0 && (
        <div className="bg-muted flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2 text-sm">
          <span>{t("contacts_page.n_selected", { count: selected.size })}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              <X className="mr-1 h-4 w-4" /> {t("contacts_page.clear_selection")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulkMode("tags")}>
              <Tag className="mr-1 h-4 w-4" /> {t("contacts_page.bulk_tags_btn")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulkMode("segments")}>
              <Layers className="mr-1 h-4 w-4" /> {t("contacts_page.bulk_segments_btn")}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={exportSelectedHref}>
                <Download className="mr-1 h-4 w-4" /> {t("contacts_page.export_selected")}
              </a>
            </Button>
            <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
              <Trash2 className="mr-1 h-4 w-4" /> {t("contacts_page.delete_selected")}
            </Button>
          </div>
        </div>
      )}

      {contacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("contacts_page.empty_title")}
          description={t("contacts_page.empty_description")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => {
                  setEditing(null)
                  setDialogOpen(true)
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> {t("contacts_page.add_contact")}
              </Button>
              <Button variant="outline" asChild>
                <Link href="/app/contacts/bulk-import">
                  <Table2 className="mr-2 h-4 w-4" /> {t("contacts_page.bulk_import")}
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border" data-pending={isPending ? "" : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label={t("contacts_page.select_all")} />
                </TableHead>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("contacts_page.col_phone")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("common.email")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("contacts_page.col_tags")}</TableHead>
                <TableHead className="hidden xl:table-cell">{t("contacts_page.col_optins")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("contacts_page.col_added")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {contacts.map((c) => (
                <TableRow key={c.uuid} data-state={selected.has(c.uuid) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox
                      checked={selected.has(c.uuid)}
                      onCheckedChange={() => toggleOne(c.uuid)}
                      aria-label={t("contacts_page.select_row")}
                    />
                  </TableCell>
                  <TableCell>
                    <Link href={`/app/contacts/${c.uuid}`} className="flex items-center gap-3 hover:underline">
                      <Avatar className="h-8 w-8">
                        {c.avatar_url && <AvatarImage src={c.avatar_url} alt="" />}
                        <AvatarFallback className="text-xs">{initials(c)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium">{displayName(c, t("contacts_page.unknown_contact"))}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{c.phone_e164 ?? "—"}</TableCell>
                  <TableCell className="hidden md:table-cell">{c.email ?? "—"}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {c.tagPivots.map((p) => (
                        <Badge
                          key={p.tag.id}
                          variant="secondary"
                          style={{ backgroundColor: `${p.tag.color}20`, color: p.tag.color }}
                        >
                          {p.tag.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <div className="flex items-center gap-1">
                      {c.opt_in_whatsapp && (
                        <span className="rounded bg-green-100 px-1 text-xs text-green-700 dark:bg-green-900/40 dark:text-green-300">
                          {t("contacts_page.channel_wa")}
                        </span>
                      )}
                      {c.opt_in_sms && (
                        <span className="rounded bg-blue-100 px-1 text-xs text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                          {t("contacts_page.channel_sms")}
                        </span>
                      )}
                      {c.opt_in_email && (
                        <span className="rounded bg-purple-100 px-1 text-xs text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                          {t("contacts_page.channel_email")}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell text-sm">
                    {format(new Date(c.created_at), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/app/contacts/${c.uuid}`}>
                            <Eye className="mr-2 h-4 w-4" /> {t("common.view")}
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            setEditing(c)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> {t("common.delete")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
            <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => goToPage(page + 1)}>
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}

      <ContactFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        contact={editing}
        staticSegments={segments}
        tags={tags}
      />

      {bulkMode && (
        <BulkManageDialog
          mode={bulkMode}
          uuids={[...selected]}
          tags={tags}
          segments={segments}
          onClose={() => setBulkMode(null)}
          onDone={() => {
            setBulkMode(null)
            setSelected(new Set())
            router.refresh()
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("contacts_page.confirm_delete_one")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("contacts_page.delete_one_list_desc", {
                name: deleteTarget ? displayName(deleteTarget, t("contacts_page.unknown_contact")) : t("contacts_page.contact_alt"),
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

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("contacts_page.confirm_delete_selected", { count: selected.size })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("contacts_page.bulk_delete_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={deleteBulk}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
