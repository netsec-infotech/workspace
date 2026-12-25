"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus,
  BookOpen,
  FileText,
  Database,
  Loader2,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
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
import { EmptyState } from "@/components/empty-state"

export interface KbRow {
  id: number
  uuid: string
  name: string
  status: string
  embedding_model: string
  documents_count: number
  created_at: string
}

export function KnowledgeBasesClient({
  knowledgeBases,
}: {
  knowledgeBases: KbRow[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<KbRow | null>(null)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    const res = await fetch("/api/app/ai/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    })
    setCreating(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("ai.kb_create_failed"))
      return
    }
    toast.success(t("ai.kb_created"))
    setName("")
    setCreateOpen(false)
    router.refresh()
  }

  async function remove(kb: KbRow) {
    const res = await fetch(`/api/app/ai/knowledge-bases/${kb.uuid}`, {
      method: "DELETE",
    })
    if (res.ok) {
      toast.success(t("ai.kb_deleted"))
      router.refresh()
    } else {
      toast.error(t("ai.kb_delete_failed"))
    }
    setDeleteTarget(null)
  }

  const totalDocs = knowledgeBases.reduce((s, kb) => s + kb.documents_count, 0)
  const activeCount = knowledgeBases.filter((kb) => kb.status === "active").length

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ai.kb_title")}
        description={t("ai.kb_subtitle")}
      >
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> {t("ai.new_kb")}
        </Button>
      </PageHeader>

      <PageOverview feature="knowledge-bases" />

      {knowledgeBases.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: t("ai.kb_title"), value: knowledgeBases.length, icon: Database },
            { label: t("common.active"), value: activeCount, icon: BookOpen },
            { label: t("ai.total_documents"), value: totalDocs, icon: FileText },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="bg-brand-gradient-soft flex h-9 w-9 items-center justify-center rounded-lg">
                  <s.icon className="text-brand h-4 w-4" />
                </div>
                <div>
                  <p className="text-xl font-bold leading-none">{s.value}</p>
                  <p className="text-muted-foreground mt-1 text-xs">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {knowledgeBases.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t("ai.kb_empty_title")}
          description={t("ai.kb_empty_description")}
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> {t("ai.new_kb")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {knowledgeBases.map((kb) => (
            <Card key={kb.uuid} className="group relative">
              <CardContent className="p-5">
                <div className="mb-3 flex items-start justify-between">
                  <div className="bg-brand-gradient-soft rounded-lg p-2">
                    <BookOpen className="text-brand h-5 w-5" />
                  </div>
                  <Badge variant={kb.status === "active" ? "default" : "secondary"}>
                    {kb.status === "active"
                      ? t("common.active")
                      : t("ai.kb_status_draft")}
                  </Badge>
                </div>
                <Link
                  href={`/app/ai/knowledge-bases/${kb.uuid}`}
                  className="hover:underline"
                >
                  <h3 className="mb-1 truncate font-semibold">{kb.name}</h3>
                </Link>
                <div className="text-muted-foreground flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    {t("ai.document_count", { count: kb.documents_count })}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 opacity-0 transition group-hover:opacity-100"
                    aria-label={t("common.delete")}
                    onClick={() => setDeleteTarget(kb)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("ai.new_kb")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={create} className="space-y-3">
            <div className="space-y-2">
              <Label>{t("common.name")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("ai.kb_name_placeholder")}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={creating || !name.trim()}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {creating ? t("ai.creating") : t("ai.create_kb")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ai.delete_kb_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? t("ai.delete_kb_description", { name: deleteTarget.name })
                : t("ai.delete_kb_description_generic")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && remove(deleteTarget)}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
