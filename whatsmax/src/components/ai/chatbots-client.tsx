"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus,
  Bot,
  Trash2,
  Settings,
  Play,
  BookOpen,
  Loader2,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { ChatbotPlayground } from "./chatbot-playground"

const TONE_OPTIONS = ["professional", "friendly", "formal", "casual"]
const NO_KB = "__none__"

// Same keys as Laravel's `ai.tone_${tone}` lookups (Pages/AI/Chatbots/Index.jsx).
const TONE_KEYS: Record<string, string> = {
  professional: "ai.tone_professional",
  friendly: "ai.tone_friendly",
  formal: "ai.tone_formal",
  casual: "ai.tone_casual",
}

export interface ChatbotRow {
  id: number
  uuid: string
  name: string
  ai_kb_id: number | null
  system_prompt: string | null
  tone: string
  max_context_chunks: number
  fallback_reply: string | null
  enabled: boolean
}

interface KbOption {
  id: number
  name: string
}

interface SettingsForm {
  name: string
  ai_kb_id: string
  system_prompt: string
  tone: string
  max_context_chunks: number
  fallback_reply: string
  enabled: boolean
}

export function ChatbotsClient({
  chatbots,
  knowledgeBases,
}: {
  chatbots: ChatbotRow[]
  knowledgeBases: KbOption[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState("")
  const [creating, setCreating] = useState(false)

  const [editing, setEditing] = useState<ChatbotRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<SettingsForm | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ChatbotRow | null>(null)
  const [playgroundFor, setPlaygroundFor] = useState<string | null>(null)

  const toneLabel = (tone: string) =>
    TONE_KEYS[tone] ? t(TONE_KEYS[tone]) : tone

  async function createBot(e: React.FormEvent) {
    e.preventDefault()
    if (!createName.trim()) return
    setCreating(true)
    const res = await fetch("/api/app/ai/chatbots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: createName.trim() }),
    })
    setCreating(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("ai.chatbot_create_failed"))
      return
    }
    toast.success(t("ai.chatbot_created"))
    setCreateName("")
    setCreateOpen(false)
    router.refresh()
  }

  function openSettings(c: ChatbotRow) {
    setEditing(c)
    setForm({
      name: c.name,
      ai_kb_id: c.ai_kb_id ? String(c.ai_kb_id) : NO_KB,
      system_prompt: c.system_prompt ?? "",
      tone: c.tone ?? "professional",
      max_context_chunks: c.max_context_chunks ?? 5,
      fallback_reply: c.fallback_reply ?? "",
      enabled: c.enabled,
    })
  }

  async function saveSettings() {
    if (!editing || !form) return
    setSaving(true)
    const res = await fetch(`/api/app/ai/chatbots/${editing.uuid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        ai_kb_id: form.ai_kb_id === NO_KB ? null : Number(form.ai_kb_id),
        system_prompt: form.system_prompt,
        tone: form.tone,
        max_context_chunks: Number(form.max_context_chunks) || 5,
        fallback_reply: form.fallback_reply,
        enabled: form.enabled,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("ai.chatbot_save_failed"))
      return
    }
    toast.success(t("ai.chatbot_updated"))
    setEditing(null)
    setForm(null)
    router.refresh()
  }

  async function remove(c: ChatbotRow) {
    const res = await fetch(`/api/app/ai/chatbots/${c.uuid}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("ai.chatbot_deleted"))
      router.refresh()
    } else {
      toast.error(t("ai.chatbot_delete_failed"))
    }
    setDeleteTarget(null)
  }

  const activeCount = chatbots.filter((c) => c.enabled).length
  const withKb = chatbots.filter((c) => c.ai_kb_id).length

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ai.chatbots_heading")}
        description={t("ai.chatbots_subtitle")}
      >
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> {t("ai.new_chatbot")}
        </Button>
      </PageHeader>

      <PageOverview feature="chatbots" />

      {chatbots.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: t("ai.stat_total_bots"), value: chatbots.length, icon: Bot },
            { label: t("common.active"), value: activeCount, icon: Zap },
            { label: t("ai.stat_with_kb"), value: withKb, icon: BookOpen },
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

      {chatbots.length === 0 ? (
        <EmptyState
          icon={Bot}
          title={t("ai.chatbots_empty_title")}
          description={t("ai.chatbots_empty_description")}
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> {t("ai.new_chatbot")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {chatbots.map((c) => {
            const kb = knowledgeBases.find((k) => k.id === c.ai_kb_id)
            return (
              <Card key={c.uuid}>
                <CardContent className="space-y-4 p-4">
                <div className="flex items-center gap-3">
                  <div className="bg-brand-gradient-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                    <Bot className="text-brand h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">{c.name}</span>
                      <Badge variant={c.enabled ? "default" : "secondary"}>
                        {c.enabled ? t("common.active") : t("ai.disabled")}
                      </Badge>
                      <Badge variant="outline">{toneLabel(c.tone)}</Badge>
                    </div>
                    <div className="text-muted-foreground mt-0.5 flex items-center gap-3 text-xs">
                      {kb ? (
                        <span className="flex items-center gap-1">
                          <BookOpen className="h-3 w-3" /> {kb.name}
                        </span>
                      ) : (
                        <span className="italic">{t("ai.no_knowledge_base")}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant={playgroundFor === c.uuid ? "secondary" : "ghost"}
                      size="sm"
                      aria-expanded={playgroundFor === c.uuid}
                      onClick={() =>
                        setPlaygroundFor((cur) => (cur === c.uuid ? null : c.uuid))
                      }
                    >
                      <Play className="mr-1.5 h-3.5 w-3.5" /> {t("ai.test")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openSettings(c)}
                    >
                      <Settings className="mr-1.5 h-3.5 w-3.5" /> {t("ai.configure")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={t("common.delete")}
                      onClick={() => setDeleteTarget(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {playgroundFor === c.uuid && <ChatbotPlayground chatbot={c} />}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("ai.new_chatbot")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={createBot} className="space-y-3">
            <div className="space-y-2">
              <Label>{t("ai.chatbot_name")}</Label>
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder={t("ai.chatbot_name_placeholder")}
                autoFocus
              />
            </div>
            <p className="text-muted-foreground text-xs">
              {t("ai.chatbot_create_hint")}
            </p>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={creating || !createName.trim()}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {creating ? t("ai.creating") : t("ai.create_chatbot")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Settings dialog */}
      <Dialog
        open={!!editing}
        onOpenChange={(v) => {
          if (!v) {
            setEditing(null)
            setForm(null)
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("ai.configure_chatbot")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("ai.tone")}</Label>
                  <Select
                    value={form.tone}
                    onValueChange={(v) => setForm({ ...form, tone: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TONE_OPTIONS.map((tone) => (
                        <SelectItem key={tone} value={tone}>
                          {toneLabel(tone)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("ai.knowledge_base")}</Label>
                <Select
                  value={form.ai_kb_id}
                  onValueChange={(v) => setForm({ ...form, ai_kb_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("ai.none")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_KB}>{t("ai.none")}</SelectItem>
                    {knowledgeBases.map((kb) => (
                      <SelectItem key={kb.id} value={String(kb.id)}>
                        {kb.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{t("ai.system_prompt")}</Label>
                <Textarea
                  value={form.system_prompt}
                  onChange={(e) =>
                    setForm({ ...form, system_prompt: e.target.value })
                  }
                  rows={3}
                  placeholder={t("ai.system_prompt_placeholder")}
                />
              </div>

              <div className="space-y-2">
                <Label>{t("ai.fallback_reply")}</Label>
                <Input
                  value={form.fallback_reply}
                  onChange={(e) =>
                    setForm({ ...form, fallback_reply: e.target.value })
                  }
                  placeholder={t("ai.fallback_reply_placeholder")}
                />
                <p className="text-muted-foreground text-xs">
                  {t("ai.fallback_reply_hint")}
                </p>
              </div>

              <div className="flex items-center gap-6">
                <div className="space-y-2">
                  <Label>{t("ai.max_context_chunks")}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    value={form.max_context_chunks}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        max_context_chunks: Number(e.target.value),
                      })
                    }
                    className="w-24"
                  />
                </div>
                <div className="flex items-center gap-3 pt-6">
                  <Switch
                    checked={form.enabled}
                    onCheckedChange={(v) => setForm({ ...form, enabled: v })}
                  />
                  <Label className="font-normal">{t("common.active")}</Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditing(null)
                setForm(null)
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button onClick={saveSettings} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? t("ai.saving") : t("ai.save_changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ai.delete_chatbot_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? t("ai.delete_chatbot_description", { name: deleteTarget.name })
                : t("ai.delete_chatbot_description_generic")}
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
