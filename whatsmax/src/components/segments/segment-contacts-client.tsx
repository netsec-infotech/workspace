"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Search, Trash2, UserPlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useTranslation } from "react-i18next"

export interface SegmentMember {
  id: number
  uuid: string
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
}

function ContactLine({ contact }: { contact: SegmentMember }) {
  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ") || "—"
  const initial = (contact.first_name?.[0] ?? contact.phone_e164?.[0] ?? "?").toUpperCase()
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar className="h-8 w-8">
        <AvatarFallback className="text-xs">{initial}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="text-muted-foreground truncate text-xs">
          {contact.phone_e164 ?? contact.email ?? ""}
        </p>
      </div>
    </div>
  )
}

/**
 * Two-pane membership manager for a static segment — ports
 * Pages/Contacts/SegmentContacts.jsx against /api/app/segments/[id]/contacts.
 */
export function SegmentContactsClient({
  segment,
  members,
  available,
  search: initialSearch,
}: {
  segment: { id: number; name: string }
  members: SegmentMember[]
  available: SegmentMember[]
  search: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [search, setSearch] = useState(initialSearch)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)

  function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    const p = new URLSearchParams()
    if (search) p.set("search", search)
    startTransition(() => router.replace(`/app/segments/${segment.id}/contacts?${p.toString()}`))
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function attach() {
    if (selected.size === 0) return
    setBusy(true)
    const res = await fetch(`/api/app/segments/${segment.id}/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact_ids: [...selected] }),
    })
    setBusy(false)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(body?.message || t("contacts_page.seg_toast_add_failed"))
      return
    }
    toast.success(t("contacts_page.seg_toast_added", { count: body.attached ?? selected.size }))
    setSelected(new Set())
    router.refresh()
  }

  async function detach(contact: SegmentMember) {
    if (!window.confirm(t("contacts_page.seg_confirm_remove"))) return
    setBusy(true)
    const res = await fetch(`/api/app/segments/${segment.id}/contacts`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact_ids: [contact.id] }),
    })
    setBusy(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("contacts_page.seg_toast_remove_failed"))
      return
    }
    toast.success(t("contacts_page.seg_toast_removed"))
    router.refresh()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2" data-pending={isPending ? "" : undefined}>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="text-muted-foreground h-4 w-4" /> {t("contacts_page.seg_in_segment")}
            <Badge variant="secondary">{members.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[420px] overflow-y-auto">
            {members.length === 0 ? (
              <p className="text-muted-foreground px-4 py-6 text-center text-sm">
                {t("contacts_page.seg_empty_current")}
              </p>
            ) : (
              <ul className="divide-y">
                {members.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <ContactLine contact={c} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive h-8 w-8"
                      aria-label={t("contacts_page.seg_remove_title")}
                      disabled={busy}
                      onClick={() => detach(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="text-muted-foreground h-4 w-4" /> {t("contacts_page.seg_add_contacts")}
          </CardTitle>
          <form onSubmit={submitSearch} className="relative">
            <Search className="text-muted-foreground absolute left-2.5 top-2.5 h-4 w-4" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("contacts_page.seg_search_placeholder")}
              className="pl-9"
            />
          </form>
        </CardHeader>
        <CardContent className="space-y-3 p-0">
          <div className="max-h-[360px] overflow-y-auto">
            {available.length === 0 ? (
              <p className="text-muted-foreground px-4 py-6 text-center text-sm">
                {search ? t("contacts_page.seg_empty_available_search") : t("contacts_page.seg_empty_available")}
              </p>
            ) : (
              <ul className="divide-y">
                {available.map((c) => (
                  <li key={c.id}>
                    <label className="hover:bg-muted/50 flex cursor-pointer items-center gap-3 px-4 py-2">
                      <Checkbox
                        checked={selected.has(c.id)}
                        onCheckedChange={() => toggle(c.id)}
                        aria-label={t("contacts_page.seg_select_contact", { name: c.first_name ?? c.phone_e164 ?? t("contacts_page.contact_alt") })}
                      />
                      <ContactLine contact={c} />
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex items-center justify-between border-t px-4 py-3">
            <span className="text-muted-foreground text-xs">
              {t("contacts_page.n_selected", { count: selected.size })} · {t("contacts_page.seg_showing_limit")}
            </span>
            <Button size="sm" onClick={attach} disabled={busy || selected.size === 0}>
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="mr-2 h-4 w-4" />
              )}
              {t("contacts_page.seg_add_n", { count: selected.size })}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
