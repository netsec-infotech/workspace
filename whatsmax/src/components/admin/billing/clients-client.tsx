"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { signIn } from "next-auth/react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus, Search, Download, MoreHorizontal, Users, CreditCard, Pencil, Trash2, LogIn, Loader2, Palette,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { ClientBrandingForm } from "./client-branding-form"

export interface ClientRow {
  id: number
  name: string
  email: string | null
  phone: string | null
  address: string | null
  status: string
  base_currency: string
  currency_symbol: string
  currency_position: string
  subscription: { name: string } | null
}
interface PlanOption {
  id: number
  name: string
}
interface ClientUser {
  id: number
  name: string
  email: string
  client_role: string | null
  status: string
}

const emptyClient = {
  name: "", email: "", phone: "", address: "", status: "active",
  // Blank currency fields inherit the platform default currency (Clients/Index.jsx).
  base_currency: "", currency_symbol: "", currency_position: "",
}
const emptyUser = {
  name: "", email: "", password: "", password_confirmation: "",
  client_role: "staff", status: "active",
}

export function ClientsClient({
  clients, plans, filters, page, lastPage, total, openUsersForId,
}: {
  clients: ClientRow[]
  plans: PlanOption[]
  filters: { search?: string }
  /** `?id=…&users=1` from the admin global search — opens Manage Users for that client. */
  openUsersForId?: number
  page: number
  lastPage: number
  total: number
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [search, setSearch] = useState(filters.search ?? "")

  const [clientOpen, setClientOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<ClientRow | null>(null)
  const [clientForm, setClientForm] = useState(emptyClient)
  const [savingClient, setSavingClient] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<ClientRow | null>(null)

  const [brandingClient, setBrandingClient] = useState<ClientRow | null>(null)

  const [assignOpen, setAssignOpen] = useState(false)
  const [assignClient, setAssignClient] = useState<ClientRow | null>(null)
  const [assignPlanId, setAssignPlanId] = useState<string>("")
  const [assignCycle, setAssignCycle] = useState("monthly")

  const initialUsersClient = openUsersForId ? (clients.find((c) => c.id === openUsersForId) ?? null) : null
  const [usersOpen, setUsersOpen] = useState(Boolean(initialUsersClient))
  const [usersClient, setUsersClient] = useState<ClientRow | null>(initialUsersClient)
  const [users, setUsers] = useState<ClientUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [userForm, setUserForm] = useState(emptyUser)
  const [editingUser, setEditingUser] = useState<ClientUser | null>(null)
  const [savingUser, setSavingUser] = useState(false)

  const pushSearch = useCallback(() => {
    const p = new URLSearchParams(params.toString())
    if (search) p.set("search", search)
    else p.delete("search")
    p.delete("page")
    router.push(`${pathname}?${p.toString()}`)
  }, [search, params, pathname, router])

  function goToPage(n: number) {
    const p = new URLSearchParams(params.toString())
    p.set("page", String(n))
    router.push(`${pathname}?${p.toString()}`)
  }

  // ---- Client create/edit ----
  function openCreateClient() {
    setEditingClient(null)
    setClientForm(emptyClient)
    setClientOpen(true)
  }
  function openEditClient(c: ClientRow) {
    setEditingClient(c)
    setClientForm({
      name: c.name, email: c.email ?? "", phone: c.phone ?? "", address: c.address ?? "",
      status: c.status, base_currency: c.base_currency, currency_symbol: c.currency_symbol,
      currency_position: c.currency_position,
    })
    setClientOpen(true)
  }
  async function saveClient() {
    setSavingClient(true)
    const url = editingClient ? `/api/admin/clients/${editingClient.id}` : "/api/admin/clients"
    const res = await fetch(url, {
      method: editingClient ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clientForm),
    })
    setSavingClient(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("admin.client_save_failed"))
      return
    }
    toast.success(editingClient ? t("admin.client_updated") : t("admin.client_created"))
    setClientOpen(false)
    router.refresh()
  }

  async function deleteClient() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/clients/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("admin.client_deleted"))
      router.refresh()
    } else {
      toast.error(t("admin.client_delete_failed"))
    }
    setDeleteTarget(null)
  }

  // ---- Assign plan ----
  function openAssign(c: ClientRow) {
    setAssignClient(c)
    setAssignPlanId(plans[0] ? String(plans[0].id) : "")
    setAssignCycle("monthly")
    setAssignOpen(true)
  }
  async function submitAssign() {
    if (!assignClient || !assignPlanId) return
    const res = await fetch(`/api/admin/clients/${assignClient.id}/assign-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan_id: Number(assignPlanId), billing_cycle: assignCycle }),
    })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("admin.assign_plan_failed"))
      return
    }
    toast.success(t("admin.plan_assigned"))
    setAssignOpen(false)
    router.refresh()
  }

  // ---- Manage users ----
  function openUsers(c: ClientRow) {
    setUsersClient(c)
    setUsers([])
    setUserForm(emptyUser)
    setEditingUser(null)
    setUsersOpen(true)
  }
  useEffect(() => {
    if (!usersOpen || !usersClient) return
    // Defer to a timer so setLoadingUsers(true) runs in a callback rather than
    // synchronously in the effect body (react-hooks/set-state-in-effect).
    const id = usersClient.id
    const timer = setTimeout(() => {
      setLoadingUsers(true)
      fetch(`/api/admin/clients/${id}`)
        .then((r) => (r.ok ? r.json() : { users: [] }))
        .then((d) => setUsers(d.users ?? []))
        .finally(() => setLoadingUsers(false))
    }, 0)
    return () => clearTimeout(timer)
  }, [usersOpen, usersClient])

  async function saveUser() {
    if (!usersClient) return
    setSavingUser(true)
    const url = editingUser
      ? `/api/admin/clients/${usersClient.id}/users/${editingUser.id}`
      : `/api/admin/clients/${usersClient.id}/users`
    const res = await fetch(url, {
      method: editingUser ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userForm),
    })
    setSavingUser(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("admin.user_save_failed"))
      return
    }
    const { user } = await res.json()
    setUsers((prev) =>
      editingUser ? prev.map((u) => (u.id === user.id ? user : u)) : [...prev, user]
    )
    setUserForm(emptyUser)
    setEditingUser(null)
    toast.success(editingUser ? t("admin.user_updated") : t("admin.user_added"))
    router.refresh()
  }
  function editUser(u: ClientUser) {
    setEditingUser(u)
    setUserForm({
      name: u.name, email: u.email, password: "", password_confirmation: "",
      client_role: u.client_role ?? "staff", status: u.status,
    })
  }
  async function deleteUser(u: ClientUser) {
    if (!usersClient) return
    const res = await fetch(`/api/admin/clients/${usersClient.id}/users/${u.id}`, { method: "DELETE" })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("admin.user_remove_failed"))
      return
    }
    setUsers((prev) => prev.filter((x) => x.id !== u.id))
    toast.success(t("admin.user_removed"))
    router.refresh()
  }

  // ---- Impersonate ----
  async function impersonate(c: ClientRow) {
    const res = await fetch(`/api/admin/clients/${c.id}/impersonate`, { method: "POST" })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("admin.impersonate_failed"))
      return
    }
    const { token } = await res.json()
    const result = await signIn("web", { token, redirect: false })
    if (!result || result.error) {
      toast.error(t("admin.impersonate_failed"))
      return
    }
    // Full reload, not router.push: signIn("web") swapped the session cookie, so the
    // cached admin RSC payloads must be discarded before the app shell renders.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/app"
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("admin.client_management")} description={t("admin.client_count_summary", { count: total })}>
        <Button variant="outline" asChild>
          <a href={`/api/admin/clients/export${filters.search ? `?search=${encodeURIComponent(filters.search)}` : ""}`}>
            <Download className="mr-2 h-4 w-4" /> {t("admin.export_csv")}
          </a>
        </Button>
        <Button onClick={openCreateClient}>
          <Plus className="mr-2 h-4 w-4" /> {t("admin.add_client")}
        </Button>
      </PageHeader>

      <PageOverview feature="admin-clients" />

      <form
        onSubmit={(e) => { e.preventDefault(); pushSearch() }}
        className="relative max-w-sm"
      >
        <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("admin.search_clients")}
          className="pl-9"
        />
      </form>

      {clients.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("admin.no_clients_found")}
          description={t("admin.no_clients_hint")}
          action={<Button onClick={openCreateClient}><Plus className="mr-2 h-4 w-4" /> {t("admin.add_client")}</Button>}
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("admin.col_name")}</TableHead>
                <TableHead>{t("admin.col_email")}</TableHead>
                <TableHead>{t("admin.col_status")}</TableHead>
                <TableHead>{t("admin.col_subscription")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.email ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant={c.status === "active" ? "default" : "secondary"} className="capitalize">
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {c.subscription ? (
                      <Badge variant="outline">{c.subscription.name}</Badge>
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
                        <DropdownMenuItem onClick={() => openUsers(c)}>
                          <Users className="mr-2 h-4 w-4" /> {t("admin.manage_users_title")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openAssign(c)}>
                          <CreditCard className="mr-2 h-4 w-4" /> {t("admin.assign_plan_title")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setBrandingClient(c)}>
                          <Palette className="mr-2 h-4 w-4" /> {t("admin.branding")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => impersonate(c)}>
                          <LogIn className="mr-2 h-4 w-4" /> {t("admin.impersonate_title")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => openEditClient(c)}>
                          <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(c)}>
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
          <p className="text-muted-foreground text-sm">{t("admin.page_of", { page, lastPage })}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>{t("common.previous")}</Button>
            <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => goToPage(page + 1)}>{t("common.next")}</Button>
          </div>
        </div>
      )}

      {/* Client create/edit dialog */}
      <Dialog open={clientOpen} onOpenChange={setClientOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingClient ? t("admin.edit_client_title") : t("admin.add_client")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("common.name")}</Label>
              <Input value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("common.email")}</Label>
                <Input type="email" value={clientForm.email} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("admin.phone")}</Label>
                <Input value={clientForm.phone} onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("admin.address")}</Label>
              <Input value={clientForm.address} onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("admin.col_status")}</Label>
                <Select value={clientForm.status} onValueChange={(v) => setClientForm({ ...clientForm, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t("common.active")}</SelectItem>
                    <SelectItem value="inactive">{t("common.inactive")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("admin.base_currency")}</Label>
                <Input value={clientForm.base_currency} placeholder={t("admin.currency_inherit")} maxLength={10} onChange={(e) => setClientForm({ ...clientForm, base_currency: e.target.value.toUpperCase() })} />
                <p className="text-muted-foreground text-xs">{t("admin.iso_currency_hint")}</p>
              </div>
              <div className="space-y-2">
                <Label>{t("admin.currency_symbol")}</Label>
                <Input value={clientForm.currency_symbol} placeholder={t("admin.currency_inherit")} maxLength={16} onChange={(e) => setClientForm({ ...clientForm, currency_symbol: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("admin.currency_position")}</Label>
                <Select
                  value={clientForm.currency_position || "inherit"}
                  onValueChange={(v) => setClientForm({ ...clientForm, currency_position: v === "inherit" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inherit">{t("admin.currency_inherit")}</SelectItem>
                    <SelectItem value="before">{t("admin.currency_position_before")}</SelectItem>
                    <SelectItem value="after">{t("admin.currency_position_after")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClientOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={saveClient} disabled={savingClient || !clientForm.name.trim()}>
              {savingClient && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingClient ? t("common.save") : t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign plan dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admin.assign_plan_title")}</DialogTitle>
            <DialogDescription>{assignClient?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("admin.select_plan")}</Label>
              <Select value={assignPlanId} onValueChange={setAssignPlanId}>
                <SelectTrigger><SelectValue placeholder={t("admin.select_plan")} /></SelectTrigger>
                <SelectContent>
                  {plans.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("admin.billing_cycle")}</Label>
              <Select value={assignCycle} onValueChange={setAssignCycle}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">{t("admin.monthly")}</SelectItem>
                  <SelectItem value="yearly">{t("admin.yearly")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={submitAssign} disabled={!assignPlanId}>{t("admin.assign_plan_btn")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manage users dialog */}
      <Dialog open={usersOpen} onOpenChange={setUsersOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("admin.manage_users_title_modal")} — {usersClient?.name}</DialogTitle>
          </DialogHeader>

          <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.name")}</TableHead>
                  <TableHead>{t("common.email")}</TableHead>
                  <TableHead>{t("admin.role_label")}</TableHead>
                  <TableHead>{t("admin.col_status")}</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingUsers && (
                  <TableRow><TableCell colSpan={5} className="text-muted-foreground text-center text-sm">{t("admin.loading_users")}</TableCell></TableRow>
                )}
                {!loadingUsers && users.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-muted-foreground text-center text-sm">{t("admin.no_users_yet")}</TableCell></TableRow>
                )}
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>{u.name}</TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell className="capitalize">{u.client_role}</TableCell>
                    <TableCell><Badge variant={u.status === "active" ? "default" : "secondary"} className="capitalize">{u.status}</Badge></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => editUser(u)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteUser(u)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-lg border p-3">
            <p className="mb-3 text-sm font-medium">{editingUser ? t("admin.edit_user") : t("admin.add_user")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("common.name")}</Label>
                <Input value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("common.email")}</Label>
                <Input type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("auth.password")} {editingUser && <span className="text-muted-foreground text-xs">{t("admin.leave_blank_to_keep")}</span>}</Label>
                <Input type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("admin.confirm_password_label")}</Label>
                <Input type="password" value={userForm.password_confirmation} onChange={(e) => setUserForm({ ...userForm, password_confirmation: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("admin.role_label")}</Label>
                <Select value={userForm.client_role} onValueChange={(v) => setUserForm({ ...userForm, client_role: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="administrator">{t("admin.administrator")}</SelectItem>
                    <SelectItem value="staff">{t("admin.staff")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("admin.col_status")}</Label>
                <Select value={userForm.status} onValueChange={(v) => setUserForm({ ...userForm, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t("common.active")}</SelectItem>
                    <SelectItem value="inactive">{t("common.inactive")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              {editingUser && (
                <Button variant="ghost" size="sm" onClick={() => { setEditingUser(null); setUserForm(emptyUser) }}>{t("admin.cancel_edit")}</Button>
              )}
              <Button size="sm" onClick={saveUser} disabled={savingUser || !userForm.name.trim() || !userForm.email.trim()}>
                {savingUser && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingUser ? t("common.save") : t("admin.add_user")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Branding dialog */}
      {brandingClient && (
        <ClientBrandingForm
          clientId={brandingClient.id}
          open={!!brandingClient}
          onOpenChange={(v) => !v && setBrandingClient(null)}
          onSaved={() => router.refresh()}
        />
      )}

      {/* Delete client confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("admin.delete_client_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("admin.delete_client_confirm", { name: deleteTarget?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={deleteClient}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
