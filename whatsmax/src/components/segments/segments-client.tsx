"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Tag, MoreHorizontal, Pencil, Trash2, Zap, List, Users, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
import { SegmentFormDialog, type SegmentLike } from "./segment-form-dialog"
import { useTranslation } from "react-i18next"

export function SegmentsClient({ segments }: { segments: SegmentLike[] & { contact_count?: number }[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<SegmentLike | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<(SegmentLike & { contact_count?: number }) | null>(null)

  async function onDelete() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/segments/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("contacts_page.seg_toast_deleted"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("contacts_page.seg_toast_delete_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("contacts_page.segments")} description={t("contacts_page.seg_subtitle")}>
        <Button
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> {t("contacts_page.seg_new")}
        </Button>
      </PageHeader>

      <PageOverview feature="segments" />

      {segments.length === 0 ? (
        <EmptyState
          icon={Tag}
          title={t("contacts_page.seg_empty_title")}
          description={t("contacts_page.seg_empty_description")}
          action={
            <Button
              onClick={() => {
                setEditing(null)
                setDialogOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> {t("contacts_page.seg_new")}
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("contacts_page.seg_col_type")}</TableHead>
                <TableHead>{t("contacts_page.seg_col_contacts")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {segments.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="gap-1">
                      {s.type === "dynamic" ? (
                        <Zap className="h-3 w-3" />
                      ) : (
                        <List className="h-3 w-3" />
                      )}
                      {s.type === "dynamic" ? t("contacts_page.seg_type_dynamic") : t("contacts_page.seg_type_static")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Link href={`/app/contacts?segment=${s.id}`} className="hover:underline">
                      {(s as { contact_count?: number }).contact_count ?? 0}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {/* Segments.jsx:92-96 — view contacts / manage members (static only) */}
                        <DropdownMenuItem asChild>
                          <Link href={`/app/contacts?segment=${s.id}`}>
                            <Users className="mr-2 h-4 w-4" /> {t("contacts_page.seg_view_contacts")}
                          </Link>
                        </DropdownMenuItem>
                        {s.type === "static" && (
                          <DropdownMenuItem asChild>
                            <Link href={`/app/segments/${s.id}/contacts`}>
                              <UserPlus className="mr-2 h-4 w-4" /> {t("contacts_page.seg_manage_contacts")}
                            </Link>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => {
                            setEditing(s)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(s)}>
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

      <SegmentFormDialog open={dialogOpen} onOpenChange={setDialogOpen} segment={editing} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("contacts_page.seg_confirm_delete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("contacts_page.seg_delete_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
