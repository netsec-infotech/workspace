"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { format } from "date-fns"
import { toast } from "sonner"
import { Plus, Pencil, Trash2, Loader2, Search, Power } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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

export interface RoleOption {
  id: number
  key: string
  name: string
}

export interface AdminRow {
  id: number
  name: string
  email: string
  status: string
  roles: RoleOption[]
  role_ids: number[]
  created_at: string
}

interface FormState {
  name: string
  email: string
  password: string
  password_confirmation: string
  status: string
  role_ids: Set<number>
}

export function AdminsClient({
  admins,
  roles,
  currentAdminId,
  filters = {},
  page = 1,
  lastPage = 1,
  total,
}: {
  admins: AdminRow[]
  roles: RoleOption[]
  currentAdminId: number
  filters?: { search?: string }
  page?: number
  lastPage?: number
  total?: number
}) {
  const router = useRouter()
  const [search, setSearch] = useState(filters.search ?? "")
  const [toggling, setToggling] = useState<number | null>(null)

  function pageHref(p: number) {
    const params = new URLSearchParams()
    if (filters.search) params.set("search", filters.search)
    if (p > 1) params.set("page", String(p))
    const qs = params.toString()
    return `/admin/admins${qs ? `?${qs}` : ""}`
  }
  function pushSearch() {
    router.push(search.trim() ? `/admin/admins?search=${encodeURIComponent(search.trim())}` : "/admin/admins")
  }

  // AdminUserController@toggleStatus — quick ACTIVE ⇄ INACTIVE switch.
  async function toggleStatus(a: AdminRow) {
    setToggling(a.id)
    try {
      const res = await fetch(`/api/admin/admins/${a.id}/toggle-status`, { method: "POST" })
      const b = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(b?.message || "Could not update status.")
        return
      }
      toast.success("Status updated.")
      router.refresh()
    } finally {
      setToggling(null)
    }
  }
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AdminRow | null>(null)
  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    password: "",
    password_confirmation: "",
    status: "ACTIVE",
    role_ids: new Set(),
  })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminRow | null>(null)

  function openCreate() {
    setEditing(null)
    setForm({ name: "", email: "", password: "", password_confirmation: "", status: "ACTIVE", role_ids: new Set() })
    setDialogOpen(true)
  }

  function openEdit(a: AdminRow) {
    setEditing(a)
    setForm({
      name: a.name,
      email: a.email,
      password: "",
      password_confirmation: "",
      status: a.status,
      role_ids: new Set(a.role_ids),
    })
    setDialogOpen(true)
  }

  function toggleRole(id: number, on: boolean) {
    setForm((f) => {
      const next = new Set(f.role_ids)
      if (on) next.add(id)
      else next.delete(id)
      return { ...f, role_ids: next }
    })
  }

  async function save() {
    if (form.password && form.password !== form.password_confirmation) {
      toast.error("The password confirmation does not match.")
      return
    }
    setSaving(true)
    const roleIds = [...form.role_ids]
    try {
      if (editing) {
        const res = await fetch(`/api/admin/admins/${editing.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            email: form.email,
            password: form.password,
            password_confirmation: form.password_confirmation,
            status: form.status,
          }),
        })
        if (!res.ok) throw await res.json().catch(() => ({}))
        const roleRes = await fetch(`/api/admin/admins/${editing.id}/roles`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role_ids: roleIds }),
        })
        if (!roleRes.ok) throw await roleRes.json().catch(() => ({}))
        toast.success("Admin updated.")
      } else {
        const res = await fetch("/api/admin/admins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            email: form.email,
            password: form.password,
            password_confirmation: form.password_confirmation,
            status: form.status,
            role_ids: roleIds,
          }),
        })
        if (!res.ok) throw await res.json().catch(() => ({}))
        toast.success("Admin created.")
      }
      setDialogOpen(false)
      router.refresh()
    } catch (e) {
      const b = e as { message?: string; errors?: Record<string, string[]> }
      toast.error(Object.values(b?.errors ?? {})[0]?.[0] || b?.message || "Could not save admin.")
    } finally {
      setSaving(false)
    }
  }

  async function remove(a: AdminRow) {
    const res = await fetch(`/api/admin/admins/${a.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Admin deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete admin.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Admin users" description="Manage admin accounts and their roles.">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New admin
        </Button>
      </PageHeader>

      <PageOverview feature="admin-admins" />

      <form
        onSubmit={(e) => { e.preventDefault(); pushSearch() }}
        className="flex max-w-md items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline">Search</Button>
        {filters.search && (
          <Button type="button" variant="ghost" onClick={() => { setSearch(""); router.push("/admin/admins") }}>
            Clear
          </Button>
        )}
      </form>

      <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden lg:table-cell">Created</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">
                  {a.name}
                  {a.id === currentAdminId && (
                    <Badge variant="outline" className="ml-2">
                      You
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell">{a.email}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {a.roles.length === 0 && (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                    {a.roles.map((r) => (
                      <Badge key={r.id} variant="secondary">
                        {r.name}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={a.status === "ACTIVE" ? "default" : "secondary"}>
                    {a.status === "ACTIVE" ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
                  {format(new Date(a.created_at), "MMM d, yyyy")}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title={a.status === "ACTIVE" ? "Deactivate" : "Activate"}
                      disabled={a.id === currentAdminId || toggling === a.id}
                      onClick={() => toggleStatus(a)}
                    >
                      {toggling === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(a)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive h-8 w-8"
                      disabled={a.id === currentAdminId}
                      onClick={() => setDeleteTarget(a)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {admins.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground py-8 text-center text-sm">
                  No admin users found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {lastPage > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page} of {lastPage}{typeof total === "number" ? ` · ${total} admins` : ""}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild disabled={page <= 1}>
              <Link href={pageHref(page - 1)} aria-disabled={page <= 1}>Previous</Link>
            </Button>
            <Button variant="outline" size="sm" asChild disabled={page >= lastPage}>
              <Link href={pageHref(page + 1)} aria-disabled={page >= lastPage}>Next</Link>
            </Button>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit admin" : "New admin"}</DialogTitle>
            <DialogDescription>
              {editing ? "Update this admin account." : "Create a new admin account."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>{editing ? "New password (leave blank to keep)" : "Password"}</Label>
              <Input
                type="password"
                value={form.password}
                placeholder={editing ? "••••••••" : "Min. 8 characters"}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Confirm password</Label>
              <Input
                type="password"
                value={form.password_confirmation}
                placeholder={editing ? "••••••••" : "Repeat the password"}
                onChange={(e) => setForm((f) => ({ ...f, password_confirmation: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE" disabled={editing?.id === currentAdminId}>
                    Inactive
                  </SelectItem>
                </SelectContent>
              </Select>
              {editing?.id === currentAdminId && (
                <p className="text-muted-foreground text-xs">You cannot deactivate yourself.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Roles</Label>
              <div className="space-y-2 rounded-lg border p-3">
                {roles.length === 0 && (
                  <p className="text-muted-foreground text-sm">No roles defined yet.</p>
                )}
                {roles.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.role_ids.has(r.id)}
                      onCheckedChange={(c) => toggleRole(r.id, Boolean(c))}
                    />
                    <span>{r.name}</span>
                    <span className="text-muted-foreground font-mono text-xs">{r.key}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create admin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete admin?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove {deleteTarget?.name}&apos;s admin account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && remove(deleteTarget)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
