"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus,
  Zap,
  Play,
  Pause,
  Pencil,
  Trash2,
  BarChart2,
  Loader2,
  Clock,
  Sparkles,
  AlertTriangle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { TRIGGER_DEFS, TRIGGER_DEF_MAP, STATUS_BADGE } from "./node-defs"

export interface AutomationRow {
  uuid: string
  name: string
  status: string
  trigger_type: string | null
  run_count: number
  steps: number
  updated_at: string
}

function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

/** Example prompts (Laravel: automation.ai_example_*), resolved with t() at render time. */
const AI_EXAMPLE_KEYS = [
  "automation.ai_example_welcome",
  "automation.ai_example_abandoned",
  "automation.ai_example_faq",
]

export function AutomationsClient({ automations }: { automations: AutomationRow[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [triggerType, setTriggerType] = useState<string>("inbound_message")
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AutomationRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState("")
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  /**
   * Generate a whole automation from a prompt: create a draft, let the AI fill
   * its graph, then open the builder. A generation failure rolls the empty
   * draft back so the list is never littered. Mirrors the Laravel index's
   * "Generate with AI" (generate with persist=true → redirect to the builder).
   */
  async function onGenerate() {
    const prompt = aiPrompt.trim()
    if (prompt.length < 3) {
      setAiError(t("automation.ai_prompt_required"))
      return
    }
    setAiLoading(true)
    setAiError(null)

    const createRes = await fetch("/api/app/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "AI automation" }),
    })
    if (!createRes.ok) {
      const b = await createRes.json().catch(() => ({}))
      setAiError(b?.message || t("automation.create_failed"))
      setAiLoading(false)
      return
    }
    const { uuid } = await createRes.json()

    const res = await fetch(`/api/app/automations/${uuid}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, persist: true }),
    })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      await fetch(`/api/app/automations/${uuid}`, { method: "DELETE" }).catch(() => {})
      setAiError(b?.message || t("automation.ai_failed"))
      setAiLoading(false)
      return
    }
    toast.success(t("automation.ai_generated_toast"))
    router.push(`/app/automations/${uuid}/builder`)
  }

  async function onCreate() {
    if (!name.trim()) {
      toast.error(t("automation.name_required"))
      return
    }
    setCreating(true)
    const res = await fetch("/api/app/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), trigger_type: triggerType }),
    })
    setCreating(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.create_failed"))
      return
    }
    const { uuid } = await res.json()
    toast.success(t("automation.created_toast"))
    router.push(`/app/automations/${uuid}/builder`)
  }

  async function toggleStatus(a: AutomationRow) {
    const next = a.status === "active" ? "paused" : "active"
    setBusy(a.uuid)
    const res = await fetch(`/api/app/automations/${a.uuid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    })
    setBusy(null)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.status_update_failed"))
      return
    }
    toast.success(next === "active" ? t("automation.activated_toast") : t("automation.paused_toast"))
    router.refresh()
  }

  async function onDelete() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/automations/${deleteTarget.uuid}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("automation.deleted_toast"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.delete_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("automation.title")} description={t("automation.subtitle")}>
        <Button
          variant="outline"
          onClick={() => {
            setAiError(null)
            setAiOpen(true)
          }}
          className="text-purple-600 dark:text-purple-400"
        >
          <Sparkles className="mr-2 h-4 w-4" /> {t("automation.ai_generate")}
        </Button>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> {t("automation.new_automation")}
        </Button>
      </PageHeader>

      <PageOverview feature="automations" />

      {automations.length === 0 ? (
        <EmptyState
          icon={Zap}
          title={t("automation.empty_title")}
          description={t("automation.empty_description")}
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> {t("automation.new_automation")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {automations.map((a) => {
            const trigger = a.trigger_type ? TRIGGER_DEF_MAP[a.trigger_type] : undefined
            const TriggerIcon = trigger?.icon ?? Zap
            const badge = STATUS_BADGE[a.status] ?? STATUS_BADGE.draft
            return (
              <div
                key={a.uuid}
                className="bg-card flex flex-col rounded-xl border p-5 transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="bg-brand-gradient-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                      <Zap className="text-brand h-4 w-4" />
                    </span>
                    <Link
                      href={`/app/automations/${a.uuid}/builder`}
                      className="hover:text-brand truncate font-semibold"
                      title={a.name}
                    >
                      {a.name}
                    </Link>
                  </div>
                  <Badge className={badge.className}>{t(badge.labelKey)}</Badge>
                </div>

                <div className="text-muted-foreground mt-4 flex items-center gap-2 text-sm">
                  <TriggerIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {trigger ? t(trigger.labelKey) : t("automation.no_trigger")}
                  </span>
                </div>

                <div className="bg-muted/50 mt-4 grid grid-cols-3 divide-x rounded-lg py-3 text-center">
                  <div className="px-1">
                    <div className="text-base font-semibold">{a.run_count}</div>
                    <div className="text-muted-foreground mt-0.5 text-[11px] uppercase tracking-wide">
                      {t("automation.col_runs")}
                    </div>
                  </div>
                  <div className="px-1">
                    <div className="text-base font-semibold">{a.steps}</div>
                    <div className="text-muted-foreground mt-0.5 text-[11px] uppercase tracking-wide">
                      {t("automation.steps")}
                    </div>
                  </div>
                  <div className="px-1">
                    <div className="flex items-center justify-center gap-1 text-sm font-semibold">
                      <Clock className="text-muted-foreground h-3.5 w-3.5" />
                      {formatDate(a.updated_at)}
                    </div>
                    <div className="text-muted-foreground mt-0.5 text-[11px] uppercase tracking-wide">
                      {t("automation.updated")}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t pt-3">
                  <Link
                    href={`/app/automations/${a.uuid}/builder`}
                    className="text-muted-foreground hover:text-brand inline-flex items-center gap-1.5 text-sm font-medium"
                  >
                    <Pencil className="h-3.5 w-3.5" /> {t("common.edit")}
                  </Link>
                  <div className="flex items-center gap-1">
                    <Link
                      href={`/app/automations/${a.uuid}/runs`}
                      className="text-muted-foreground hover:bg-muted hover:text-brand rounded-md p-1.5 transition"
                      title={t("automation.view_runs")}
                    >
                      <BarChart2 className="h-4 w-4" />
                    </Link>
                    <button
                      onClick={() => toggleStatus(a)}
                      disabled={busy === a.uuid}
                      className="text-muted-foreground hover:bg-muted hover:text-brand rounded-md p-1.5 transition disabled:opacity-50"
                      title={a.status === "active" ? t("automation.pause") : t("automation.activate")}
                    >
                      {busy === a.uuid ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : a.status === "active" ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      onClick={() => setDeleteTarget(a)}
                      className="text-muted-foreground hover:bg-muted rounded-md p-1.5 transition hover:text-red-700 dark:hover:text-red-400"
                      title={t("common.delete")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("automation.new_automation")}</DialogTitle>
            <DialogDescription>{t("automation.new_automation_hint")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("common.name")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("automation.name_placeholder")}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label>{t("automation.trigger")}</Label>
              <Select value={triggerType} onValueChange={setTriggerType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TRIGGER_DEFS.map((tr) => (
                    <SelectItem key={tr.value} value={tr.value}>
                      {t(tr.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={onCreate} disabled={creating}>
              {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {creating ? t("automation.creating") : t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={aiOpen}
        onOpenChange={(v) => {
          if (aiLoading) return
          setAiOpen(v)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />{" "}
              {t("automation.ai_title")}
            </DialogTitle>
            <DialogDescription>{t("automation.ai_subtitle")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              autoFocus
              rows={5}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              disabled={aiLoading}
              placeholder={t("automation.ai_placeholder")}
            />
            <div className="flex flex-wrap gap-1.5">
              {AI_EXAMPLE_KEYS.map((key) => {
                const ex = t(key)
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => setAiPrompt(ex)}
                    className="text-muted-foreground hover:bg-muted rounded-full border px-2.5 py-1 text-left text-[11px] transition disabled:opacity-50"
                  >
                    {ex.length > 46 ? `${ex.slice(0, 46)}…` : ex}
                  </button>
                )
              })}
            </div>
            {aiError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {aiError}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAiOpen(false)} disabled={aiLoading}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={onGenerate}
              disabled={aiLoading || aiPrompt.trim().length < 3}
              className="bg-purple-600 text-white hover:bg-purple-700"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("automation.ai_generating")}
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" /> {t("automation.ai_generate")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("automation.delete_confirm", { name: deleteTarget?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("automation.delete_automation_body", { name: deleteTarget?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
