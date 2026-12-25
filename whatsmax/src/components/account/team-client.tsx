"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2, Mail, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"

export interface MemberRow {
  id: number
  user_id: number
  name: string
  email: string
  role: string
  /** users.client_role (administrator | staff). */
  client_role?: string
  /** users.status (active | inactive). */
  status?: string
  is_owner: boolean
  is_self: boolean
  created_at: string
}

export interface InvitationRow {
  id: number
  email: string
  role: string | null
  expires_at: string
  created_at: string
}

const ROLES = [
  { value: "administrator", labelKey: "admin.administrator" },
  { value: "staff", labelKey: "admin.staff" },
]

const STATUSES = [
  { value: "active", labelKey: "client.active" },
  { value: "inactive", labelKey: "client.inactive" },
]

const ROLE_LABEL_KEYS: Record<string, string> = {
  owner: "workspaces.owner",
  member: "workspaces.member",
  administrator: "admin.administrator",
  staff: "admin.staff",
}

interface MemberFormState {
  name: string
  email: string
  password: string
  password_confirmation: string
  role: string
  status: string
}

const EMPTY_FORM: MemberFormState = {
  name: "",
  email: "",
  password: "",
  password_confirmation: "",
  role: "staff",
  status: "active",
}

function firstError(body: { message?: string; errors?: Record<string, string[]> } | null, fallback: string) {
  const errs = body?.errors ? Object.values(body.errors) : []
  return errs[0]?.[0] || body?.message || fallback
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  )
}

export function TeamClient({
  members,
  invitations,
  canManage,
}: {
  members: MemberRow[]
  invitations: InvitationRow[]
  canManage: boolean
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("staff")
  const [inviting, setInviting] = useState(false)
  const [removeMember, setRemoveMember] = useState<MemberRow | null>(null)
  // Add / Edit member modals (Team/Index.jsx:35-100, 288-366).
  const [memberOpen, setMemberOpen] = useState(false)
  const [editing, setEditing] = useState<MemberRow | null>(null)
  const [form, setForm] = useState<MemberFormState>(EMPTY_FORM)
  const [savingMember, setSavingMember] = useState(false)

  const roleLabel = (role: string) => (ROLE_LABEL_KEYS[role] ? t(ROLE_LABEL_KEYS[role]) : role)

  function openAdd() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setMemberOpen(true)
  }

  function openEdit(member: MemberRow) {
    setEditing(member)
    setForm({
      name: member.name,
      email: member.email,
      password: "",
      password_confirmation: "",
      role: member.is_owner ? member.role : member.role === "administrator" ? "administrator" : "staff",
      status: member.status ?? "active",
    })
    setMemberOpen(true)
  }

  async function saveMember(e: React.FormEvent) {
    e.preventDefault()
    if (form.password && form.password !== form.password_confirmation) {
      toast.error(t("team.password_mismatch"))
      return
    }
    setSavingMember(true)
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role,
      status: form.status,
    }
    if (form.password || !editing) {
      payload.password = form.password
      payload.password_confirmation = form.password_confirmation
    }
    const res = await fetch(
      editing ? `/api/app/team/members/${editing.id}` : "/api/app/team/members",
      {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    )
    setSavingMember(false)
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      toast.error(firstError(body, editing ? t("team.update_member_failed") : t("team.add_member_failed")))
      return
    }
    toast.success(editing ? t("team.member_updated") : t("team.member_added"))
    setMemberOpen(false)
    router.refresh()
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault()
    setInviting(true)
    const res = await fetch("/api/app/team/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), role }),
    })
    setInviting(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("team.send_invitation_failed"))
      return
    }
    toast.success(t("team.invitation_sent", { email: email.trim() }))
    setEmail("")
    setRole("staff")
    setInviteOpen(false)
    router.refresh()
  }

  async function revokeInvite(id: number) {
    const res = await fetch(`/api/app/team/invitations/${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("team.invitation_revoked"))
      router.refresh()
    } else {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("team.revoke_invitation_failed"))
    }
  }

  async function removeOne(member: MemberRow) {
    const res = await fetch(`/api/app/team/members/${member.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("team.member_removed"))
      router.refresh()
    } else {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("team.remove_member_failed"))
    }
    setRemoveMember(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("team.page_title")}
        description={t("team.subtitle")}
      >
        {canManage && (
          <>
            <Button variant="outline" onClick={openAdd}>
              <Plus className="mr-2 h-4 w-4" /> {t("client.add_member")}
            </Button>
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus className="mr-2 h-4 w-4" /> {t("client.invite_by_email")}
            </Button>
          </>
        )}
      </PageHeader>

      <PageOverview feature="team" />

      {members.length === 0 ? (
        <EmptyState icon={Users} title={t("client.no_team_members")} description={t("team.no_members_desc")} />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("client.name")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("client.email")}</TableHead>
                <TableHead>{t("client.role")}</TableHead>
                <TableHead>{t("client.status")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("team.joined")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-xs">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium">
                        {m.name}
                        {m.is_self && (
                          <span className="text-muted-foreground ml-1 text-xs">{t("team.you")}</span>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{m.email}</TableCell>
                  <TableCell>
                    <Badge variant={m.is_owner ? "default" : "secondary"}>
                      {m.is_owner ? t("workspaces.owner") : roleLabel(m.role)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        (m.status ?? "active") === "active"
                          ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }
                    >
                      {(m.status ?? "active") === "active" ? t("client.active") : t("client.inactive")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell text-sm">
                    {format(new Date(m.created_at), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(m)}
                          title={t("client.edit_member")}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canManage && !m.is_owner && !m.is_self && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setRemoveMember(m)}
                          title={t("team.remove_member")}
                        >
                          <Trash2 className="text-destructive h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("team.pending_invitations")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-lg border px-4 py-2"
              >
                <div className="flex items-center gap-3">
                  <Mail className="text-muted-foreground h-4 w-4" />
                  <div>
                    <p className="text-sm font-medium">{inv.email}</p>
                    <p className="text-muted-foreground text-xs">
                      {t("team.invitation_expires", {
                        role: roleLabel(inv.role ?? "member"),
                        date: format(new Date(inv.expires_at), "MMM d, yyyy"),
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => revokeInvite(inv.id)}
                  >
                    {t("team.revoke")}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("team.invite_by_email")}</DialogTitle>
            <DialogDescription>
              {t("team.invite_desc")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={sendInvite} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("team.email_address")}</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("team.email_placeholder")}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("client.role")}</label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {t(r.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                {t("client.cancel")}
              </Button>
              <Button type="submit" disabled={inviting || !email.trim()}>
                {inviting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                {t("team.send_invitation")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={memberOpen} onOpenChange={setMemberOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? t("client.edit_member") : t("client.add_member")}</DialogTitle>
            <DialogDescription>
              {editing
                ? t("team.edit_member_desc")
                : t("team.add_member_desc")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveMember} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("client.name")}</label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("team.email_address")}</label>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-sm font-medium">
                  {editing ? t("team.password_leave_blank") : t("client.password")}
                </label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  required={!editing}
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("client.password_confirmation")}</label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  required={!editing || form.password.length > 0}
                  value={form.password_confirmation}
                  onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("client.role")}</label>
                <Select
                  value={form.role}
                  onValueChange={(v) => setForm({ ...form, role: v })}
                  disabled={editing?.is_owner}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {editing?.is_owner && <SelectItem value="owner">{t("workspaces.owner")}</SelectItem>}
                    {ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {t(r.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("client.status")}</label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {t(r.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMemberOpen(false)}>
                {t("client.cancel")}
              </Button>
              <Button type="submit" disabled={savingMember}>
                {savingMember && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? t("client.save") : t("client.add_member")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeMember} onOpenChange={(v) => !v && setRemoveMember(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("team.remove_member_confirm", { name: removeMember?.name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("team.remove_member_desc", { name: removeMember?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("client.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => removeMember && removeOne(removeMember)}>
              {t("client.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
