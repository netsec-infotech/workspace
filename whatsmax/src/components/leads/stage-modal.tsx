"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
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
import { cn } from "@/lib/utils"
import type { BoardStage } from "./pipeline-types"

/** Swatches mirror STAGE_COLORS in the pipeline manager. */
const SWATCHES: Record<string, string> = {
  neutral: "bg-neutral-400",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  coral: "bg-red-400",
}

export function StageModal({
  stage,
  colors,
  canDelete,
  onClose,
  onSaved,
}: {
  /** An existing stage to edit, or `null` for the create form. `undefined` = closed. */
  stage: BoardStage | null | undefined
  colors: readonly string[]
  canDelete: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const open = stage !== undefined
  const isNew = stage === null

  const [name, setName] = useState(stage?.name ?? "")
  const [color, setColor] = useState(stage?.color ?? "neutral")
  const [isWon, setIsWon] = useState(stage?.is_won ?? false)
  const [isLost, setIsLost] = useState(stage?.is_lost ?? false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    const res = await fetch(
      isNew ? "/api/app/leads/pipeline/stages" : `/api/app/leads/pipeline/stages/${stage!.id}`,
      {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color, is_won: isWon, is_lost: isLost }),
      }
    )
    setBusy(false)
    if (res.ok) {
      toast.success(isNew ? t("leads.stage_created") : t("leads.stage_updated"))
      onSaved()
      onClose()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.stage_save_failed"))
    }
  }

  async function remove() {
    if (!stage) return
    setConfirmDelete(false)
    setBusy(true)
    const res = await fetch(`/api/app/leads/pipeline/stages/${stage.id}`, { method: "DELETE" })
    setBusy(false)
    if (res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.success(b?.message || t("leads.stage_deleted"))
      onSaved()
      onClose()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(
        b?.errors?.stage?.[0] || b?.message || t("leads.stage_delete_failed")
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{isNew ? t("leads.new_stage") : t("leads.edit_stage")}</DialogTitle>
            <DialogDescription>
              {t("leads.stage_modal_description")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="stage-name">{t("leads.stage_name")}</Label>
              <Input
                id="stage-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={128}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>{t("leads.stage_color")}</Label>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={c}
                    aria-pressed={color === c}
                    className={cn(
                      "h-7 w-7 rounded-full ring-offset-2 transition-shadow",
                      SWATCHES[c] ?? "bg-neutral-400",
                      color === c && "ring-brand ring-2"
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isWon}
                  onCheckedChange={(v) => {
                    setIsWon(!!v)
                    if (v) setIsLost(false)
                  }}
                />
                {t("leads.mark_as_won")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isLost}
                  onCheckedChange={(v) => {
                    setIsLost(!!v)
                    if (v) setIsWon(false)
                  }}
                />
                {t("leads.mark_as_lost")}
              </label>
              <p className="text-muted-foreground text-xs">
                {t("leads.terminal_stage_hint")}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {!isNew && canDelete ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                {t("common.delete")}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {isNew ? t("common.create") : t("common.save")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* StageModal.jsx confirm(t('leads.confirm_delete_stage')) */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leads.delete_stage")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leads.confirm_delete_stage")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>{t("leads.delete_stage")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}
