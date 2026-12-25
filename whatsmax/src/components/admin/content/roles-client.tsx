"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Pencil, Trash2, ShieldCheck, Loader2, Lock, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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

export interface RoleRow {
  id: number
  name: string
  key: string
  description: string | null
  is_system: boolean
  permissions_count: number
  admins_count: number
  permission_ids: number[]
}

export interface PermissionRow {
  id: number
  key: string
  name: string
  category: string
  description: string | null
}

interface FormState {
  name: string
  key: string
  description: string
  permission_ids: Set<number>
}

export function RolesClient({
  roles,
  permissions,
}: {
  roles: RoleRow[]
  permissions: PermissionRow[]
}) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<RoleRow | null>(null)
  const [permissionDialogOpen, setPermissionDialogOpen] = useState(false)
  const [editingPermission, setEditingPermission] = useState<PermissionRow | null>(null)
  const [permissionDeleteTarget, setPermissionDeleteTarget] = useState<PermissionRow | null>(null)
  const [savingPermission, setSavingPermission] = useState(false)
  const [permissionForm, setPermissionForm] = useState({
    key: "",
    name: "",
    category: "",
    description: "",
  })
  const [form, setForm] = useState<FormState>({
    name: "",
    key: "",
    description: "",
    permission_ids: new Set(),
  })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null)

  // role_search / permission_search (RolesPermissionsController@index) — same
  // name/key/description matching, applied client-side.
  const [roleSearch, setRoleSearch] = useState("")
  const [permissionSearch, setPermissionSearch] = useState("")
  const visibleRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase()
    if (!q) return roles
    return roles.filter((r) =>
      [r.name, r.key, r.description ?? ""].some((v) => v.toLowerCase().includes(q))
    )
  }, [roles, roleSearch])
  const visiblePermissions = useMemo(() => {
    const q = permissionSearch.trim().toLowerCase()
    if (!q) return permissions
    return permissions.filter((p) =>
      [p.name, p.key, p.category, p.description ?? ""].some((v) => v.toLowerCase().includes(q))
    )
  }, [permissions, permissionSearch])

  const grouped = useMemo(() => {
    const map = new Map<string, PermissionRow[]>()
    for (const p of visiblePermissions) {
      const list = map.get(p.category) ?? []
      list.push(p)
      map.set(p.category, list)
    }
    return [...map.entries()]
  }, [visiblePermissions])

  function openCreate() {
    setEditing(null)
    setForm({ name: "", key: "", description: "", permission_ids: new Set() })
    setDialogOpen(true)
  }

  function openEdit(r: RoleRow) {
    setEditing(r)
    setForm({
      name: r.name,
      key: r.key,
      description: r.description ?? "",
      permission_ids: new Set(r.permission_ids),
    })
    setDialogOpen(true)
  }

  function togglePermission(id: number, on: boolean) {
    setForm((f) => {
      const next = new Set(f.permission_ids)
      if (on) next.add(id)
      else next.delete(id)
      return { ...f, permission_ids: next }
    })
  }

  async function save() {
    setSaving(true)
    const permissionIds = [...form.permission_ids]
    try {
      if (editing) {
        const res = await fetch(`/api/admin/roles/${editing.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            key: form.key,
            description: form.description,
          }),
        })
        if (!res.ok) throw await res.json().catch(() => ({}))
        const permRes = await fetch(`/api/admin/roles/${editing.id}/permissions`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permission_ids: permissionIds }),
        })
        if (!permRes.ok) throw await permRes.json().catch(() => ({}))
        toast.success("Role updated.")
      } else {
        const res = await fetch("/api/admin/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            key: form.key,
            description: form.description,
            permission_ids: permissionIds,
          }),
        })
        if (!res.ok) throw await res.json().catch(() => ({}))
        toast.success("Role created.")
      }
      setDialogOpen(false)
      router.refresh()
    } catch (e) {
      const b = e as { message?: string }
      toast.error(b?.message || "Could not save role.")
    } finally {
      setSaving(false)
    }
  }

  // ── Permission catalog ────────────────────────────────────────────────────

  function openPermission(p: PermissionRow | null) {
    setEditingPermission(p)
    setPermissionForm({
      key: p?.key ?? "",
      name: p?.name ?? "",
      category: p?.category ?? "",
      description: p?.description ?? "",
    })
    setPermissionDialogOpen(true)
  }

  async function savePermission() {
    setSavingPermission(true)
    const url = editingPermission
      ? `/api/admin/permissions/${editingPermission.id}`
      : "/api/admin/permissions"
    const res = await fetch(url, {
      method: editingPermission ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: permissionForm.key,
        name: permissionForm.name,
        category: permissionForm.category,
        description: permissionForm.description || null,
      }),
    })
    setSavingPermission(false)
    if (res.ok) {
      toast.success(editingPermission ? "Permission updated." : "Permission created.")
      setPermissionDialogOpen(false)
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save the permission.")
    }
  }

  async function removePermission(p: PermissionRow) {
    const res = await fetch(`/api/admin/permissions/${p.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Permission deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete the permission.")
    }
    setPermissionDeleteTarget(null)
  }

  async function remove(r: RoleRow) {
    const res = await fetch(`/api/admin/roles/${r.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Role deleted.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete role.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & permissions"
        description="Define admin roles and the permissions granted to each."
      >
        <Button variant="outline" onClick={() => openPermission(null)}>
          <Plus className="mr-2 h-4 w-4" /> New permission
        </Button>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New role
        </Button>
      </PageHeader>

      <PageOverview feature="admin-roles" />

      <div className="relative max-w-sm">
        <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" />
        <Input
          className="pl-9"
          placeholder="Search roles…"
          value={roleSearch}
          onChange={(e) => setRoleSearch(e.target.value)}
        />
      </div>

      {visibleRoles.length === 0 && (
        <p className="text-muted-foreground text-sm">No roles match “{roleSearch}”.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleRoles.map((r) => (
          <Card key={r.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4" />
                  {r.name}
                  {r.is_system && (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="h-3 w-3" /> System
                    </Badge>
                  )}
                </CardTitle>
                <p className="text-muted-foreground mt-1 font-mono text-xs">{r.key}</p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                {!r.is_system && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive h-8 w-8"
                    onClick={() => setDeleteTarget(r)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {r.description && (
                <p className="text-muted-foreground mb-3 text-sm">{r.description}</p>
              )}
              <div className="flex gap-4 text-sm">
                <span>
                  <span className="font-medium">{r.permissions_count}</span> permissions
                </span>
                <span>
                  <span className="font-medium">{r.admins_count}</span> admins
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Permission catalog</CardTitle>
          <p className="text-muted-foreground text-sm">
            The permissions roles can be granted. Deleting one removes it from every role.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search permissions…"
              value={permissionSearch}
              onChange={(e) => setPermissionSearch(e.target.value)}
            />
          </div>
          {grouped.length === 0 && (
            <p className="text-muted-foreground text-sm">No permissions match “{permissionSearch}”.</p>
          )}
          {grouped.map(([category, perms]) => (
            <div key={category} className="rounded-lg border p-3">
              <p className="mb-2 text-sm font-medium">{category}</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {perms.map((p) => (
                  <div
                    key={p.id}
                    className="hover:bg-accent/50 flex items-center justify-between gap-2 rounded px-2 py-1"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{p.name}</p>
                      <p className="text-muted-foreground truncate font-mono text-xs">{p.key}</p>
                    </div>
                    <div className="flex shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openPermission(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="sr-only">Edit {p.name}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setPermissionDeleteTarget(p)}
                      >
                        <Trash2 className="text-destructive h-3.5 w-3.5" />
                        <span className="sr-only">Delete {p.name}</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={permissionDialogOpen} onOpenChange={setPermissionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingPermission ? "Edit permission" : "New permission"}
            </DialogTitle>
            <DialogDescription>
              The key is what the code checks, so changing it on an existing permission can
              silently revoke access.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Key</Label>
              <Input
                value={permissionForm.key}
                placeholder="manage_clients"
                onChange={(e) =>
                  setPermissionForm((f) => ({ ...f, key: e.target.value.toLowerCase() }))
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  value={permissionForm.name}
                  onChange={(e) => setPermissionForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Input
                  value={permissionForm.category}
                  placeholder="Clients"
                  onChange={(e) => setPermissionForm((f) => ({ ...f, category: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={permissionForm.description}
                onChange={(e) =>
                  setPermissionForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPermissionDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={savePermission} disabled={savingPermission}>
              {savingPermission && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingPermission ? "Save changes" : "Create permission"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!permissionDeleteTarget}
        onOpenChange={(v) => !v && setPermissionDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete permission?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{permissionDeleteTarget?.name}&rdquo; will be removed from every role that
              currently has it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => permissionDeleteTarget && removePermission(permissionDeleteTarget)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit role" : "New role"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update this role and its permissions."
                : "Create a role and assign permissions."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Key</Label>
                <Input
                  value={form.key}
                  placeholder="SUPPORT_AGENT"
                  disabled={editing?.is_system}
                  onChange={(e) => setForm((f) => ({ ...f, key: e.target.value.toUpperCase() }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>
            <div className="space-y-3">
              <Label>Permissions</Label>
              {grouped.map(([category, perms]) => (
                <div key={category} className="rounded-lg border p-3">
                  <p className="mb-2 text-sm font-medium">{category}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {perms.map((p) => (
                      <label key={p.id} className="flex items-start gap-2 text-sm">
                        <Checkbox
                          checked={form.permission_ids.has(p.id)}
                          onCheckedChange={(c) => togglePermission(p.id, Boolean(c))}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-medium">{p.name}</span>
                          {p.description && (
                            <span className="text-muted-foreground block text-xs">
                              {p.description}
                            </span>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the &ldquo;{deleteTarget?.name}&rdquo; role.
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
