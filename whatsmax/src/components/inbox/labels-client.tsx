"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Plus, Pencil, Trash2, Tag } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"

interface LabelItem {
  id: number
  name: string
  color: string
}

const COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316",
  "#eab308", "#22c55e", "#14b8a6", "#06b6d4", "#3b82f6", "#64748b",
]

export function LabelsClient({ labels }: { labels: LabelItem[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<LabelItem | null>(null)
  const [name, setName] = useState("")
  const [color, setColor] = useState(COLORS[0])

  function openCreate() {
    setEditing(null)
    setName("")
    setColor(COLORS[0])
    setOpen(true)
  }
  function openEdit(l: LabelItem) {
    setEditing(l)
    setName(l.name)
    setColor(l.color)
    setOpen(true)
  }

  async function save() {
    const url = editing ? `/api/app/labels/${editing.id}` : "/api/app/labels"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color }),
    })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("inbox.could_not_save"))
      return
    }
    toast.success(t("inbox.saved"))
    setOpen(false)
    router.refresh()
  }

  async function remove(id: number) {
    // Labels/Index.jsx: confirm before deleting.
    const label = labels.find((l) => l.id === id)
    if (!window.confirm(t("inbox.label_delete_confirm", { name: label?.name ?? "" }))) return
    const res = await fetch(`/api/app/labels/${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("inbox.deleted"))
      router.refresh()
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("inbox.labels")} description={t("inbox.labels_subtitle")}>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> {t("inbox.new_label")}
        </Button>
      </PageHeader>

      <PageOverview feature="labels" />

      {labels.length === 0 ? (
        <EmptyState icon={Tag} title={t("inbox.no_labels")} description={t("inbox.no_labels_desc")} />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {labels.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: l.color }} />
                      {l.name}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(l)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(l.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t("inbox.edit_label") : t("inbox.new_label")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("common.name")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("inbox.label_name_placeholder")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("inbox.color")}</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full border-2",
                      color === c ? "border-foreground" : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={save} disabled={!name.trim()}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
