"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Plus, Pencil, Trash2, MessageSquareText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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

interface Reply {
  id: number
  shortcut: string
  body: string
}

export function CannedRepliesClient({ replies }: { replies: Reply[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Reply | null>(null)
  const [shortcut, setShortcut] = useState("")
  const [body, setBody] = useState("")

  function openCreate() {
    setEditing(null)
    setShortcut("")
    setBody("")
    setOpen(true)
  }
  function openEdit(r: Reply) {
    setEditing(r)
    setShortcut(r.shortcut)
    setBody(r.body)
    setOpen(true)
  }

  async function save() {
    const url = editing ? `/api/app/canned-replies/${editing.id}` : "/api/app/canned-replies"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortcut, body }),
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
    // CannedReplies/Index.jsx: confirm before deleting.
    const reply = replies.find((r) => r.id === id)
    if (!window.confirm(t("inbox.canned_delete_confirm", { shortcut: reply?.shortcut ?? "" }))) return
    const res = await fetch(`/api/app/canned-replies/${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("inbox.deleted"))
      router.refresh()
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("inbox.canned_replies")}
        description={`${t("inbox.canned_replies_hint_1")} /shortcut ${t("inbox.canned_replies_hint_2")}`}
      >
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> {t("inbox.new_reply")}
        </Button>
      </PageHeader>

      <PageOverview feature="canned-replies" />

      {replies.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title={t("inbox.no_canned_replies")}
          description={t("inbox.no_canned_replies_desc")}
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("inbox.shortcut")}</TableHead>
                <TableHead>{t("inbox.body")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {replies.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono">/{r.shortcut}</TableCell>
                  <TableCell className="max-w-md truncate">{r.body}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(r.id)}>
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
            <DialogTitle>{editing ? t("inbox.edit_canned_reply") : t("inbox.new_canned_reply")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>
                {t("inbox.shortcut")}{" "}
                <span className="text-muted-foreground font-normal">{t("inbox.shortcut_hint")}</span>
              </Label>
              <Input
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder={t("inbox.shortcut_placeholder")}
              />
            </div>
            <div className="space-y-2">
              <Label>
                {t("inbox.body")}{" "}
                <span className="text-muted-foreground font-normal">
                  {t("inbox.body_hint", { token: "{{contact.first_name}}" })}
                </span>
              </Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("inbox.body_placeholder")}
                className="min-h-[100px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={save} disabled={!shortcut.trim() || !body.trim()}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
