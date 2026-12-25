"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Globe, Loader2, Pencil, Trash2, Star, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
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

export interface LocaleRow {
  code: string
  name: string
  native_name: string | null
  flag: string | null
  enabled: boolean
  is_default: boolean
  is_rtl: boolean
  sort_order: number
  /** A JSON bundle ships for this code; otherwise it renders English until translated. */
  shipped?: boolean
  /** Keys still empty or identical to English. */
  missing?: number
}

type FormState = {
  code: string
  name: string
  native_name: string
  flag: string
  enabled: boolean
  is_rtl: boolean
  sort_order: number
}

const emptyForm: FormState = {
  code: "",
  name: "",
  native_name: "",
  flag: "",
  enabled: true,
  is_rtl: false,
  sort_order: 0,
}

export function LocalesClient({ locales }: { locales: LocaleRow[] }) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<LocaleRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<LocaleRow | null>(null)

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }
  function openEdit(row: LocaleRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      native_name: row.native_name ?? "",
      flag: row.flag ?? "",
      enabled: row.enabled,
      is_rtl: row.is_rtl,
      sort_order: row.sort_order,
    })
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    const url = editing ? `/api/admin/locales/${editing.code}` : "/api/admin/locales"
    const payload = editing
      ? {
          name: form.name,
          native_name: form.native_name,
          flag: form.flag,
          enabled: form.enabled,
          is_rtl: form.is_rtl,
          sort_order: form.sort_order,
        }
      : { ...form }
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save locale.")
      return
    }
    toast.success(editing ? "Locale updated." : "Locale added.")
    setDialogOpen(false)
    router.refresh()
  }

  async function setDefault(row: LocaleRow) {
    const res = await fetch(`/api/admin/locales/${row.code}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ set_default: true }),
    })
    if (res.ok) {
      toast.success(`${row.name} is now the default language.`)
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not set default.")
    }
  }

  async function toggleEnabled(row: LocaleRow, enabled: boolean) {
    const res = await fetch(`/api/admin/locales/${row.code}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    })
    if (res.ok) router.refresh()
    else toast.error("Could not update locale.")
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/locales/${deleteTarget.code}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Language removed.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete locale.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Locales" description="Manage the languages available in the app.">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add language
        </Button>
      </PageHeader>

      <PageOverview feature="admin-locales" />

      {locales.length === 0 ? (
        <EmptyState
          icon={Globe}
          title="No languages configured"
          description="Add a language to make it available in the app."
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Add language
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Language</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>RTL</TableHead>
                <TableHead>Missing</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {locales.map((row) => (
                <TableRow key={row.code}>
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium">
                      {row.flag && <span>{row.flag}</span>}
                      {row.name}
                      {row.is_default && <Badge variant="default">Default</Badge>}
                      {row.shipped === false && (
                        <Badge variant="outline" title="No shipped bundle — falls back to English until translated">
                          no bundle
                        </Badge>
                      )}
                    </div>
                    {row.native_name && (
                      <div className="text-muted-foreground text-sm">{row.native_name}</div>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-sm">{row.code}</TableCell>
                  <TableCell>{row.is_rtl ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {row.code === "en" ? "—" : (row.missing ?? 0)}
                  </TableCell>
                  <TableCell>{row.sort_order}</TableCell>
                  <TableCell>
                    <Switch
                      checked={row.enabled}
                      onCheckedChange={(v) => toggleEnabled(row, v)}
                      aria-label="Toggle enabled"
                    />
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEdit(row)}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                        {!row.is_default && (
                          <DropdownMenuItem onClick={() => setDefault(row)}>
                            <Star className="mr-2 h-4 w-4" /> Set as default
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive"
                          disabled={row.is_default}
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit language" : "Add language"}</DialogTitle>
            <DialogDescription>
              Languages control the locales users can choose. A code without a shipped bundle
              shows English until it is translated or auto-translated.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Code</Label>
                <Input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="en"
                  disabled={!!editing}
                />
              </div>
              <div className="space-y-2">
                <Label>Flag (emoji)</Label>
                <Input
                  value={form.flag}
                  onChange={(e) => setForm((f) => ({ ...f, flag: e.target.value }))}
                  placeholder="🇺🇸"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="English"
              />
            </div>
            <div className="space-y-2">
              <Label>Native name</Label>
              <Input
                value={form.native_name}
                onChange={(e) => setForm((f) => ({ ...f, native_name: e.target.value }))}
                placeholder="English"
              />
            </div>
            <div className="space-y-2">
              <Label>Sort order</Label>
              <Input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: Number(e.target.value) || 0 }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="loc-enabled">Enabled</Label>
              <Switch
                id="loc-enabled"
                checked={form.enabled}
                onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="loc-rtl">Right-to-left (RTL)</Label>
              <Switch
                id="loc-rtl"
                checked={form.is_rtl}
                onCheckedChange={(v) => setForm((f) => ({ ...f, is_rtl: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={saving || !form.name.trim() || (!editing && !form.code.trim())}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete language?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.name} will be removed from the available languages.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
