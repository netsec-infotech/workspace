"use client"

import { useTranslation } from "react-i18next"
import { useDroppable } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { Pencil, Trophy, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { LeadCard } from "./lead-card"
import { stageDroppableId } from "./pipeline-dnd"
import type { BoardLead, BoardStage } from "./pipeline-types"

/** Column header accent, mirroring the stage colours the API offers (Laravel StageColumn.jsx STAGE_COLORS). */
export const STAGE_COLORS: Record<string, string> = {
  neutral: "bg-neutral-400",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  coral: "bg-red-400",
}

/**
 * One pipeline column: a droppable for the whole stage plus a sortable list of
 * its cards. Port of Laravel `Pages/Leads/Partials/StageColumn.jsx`.
 */
export function StageColumn({
  stage,
  onOpenLead,
  onEditStage,
}: {
  stage: BoardStage
  onOpenLead: (lead: BoardLead) => void
  onEditStage: (stage: BoardStage) => void
}) {
  const { t } = useTranslation()
  const { setNodeRef, isOver } = useDroppable({
    id: stageDroppableId(stage.id),
    data: { type: "stage", stage },
  })
  const leadIds = stage.leads.map((l) => l.id)
  const truncated = Math.max(0, stage.total - stage.leads.length)

  return (
    <div className="bg-muted/40 flex w-72 shrink-0 flex-col rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "h-2.5 w-2.5 shrink-0 rounded-full",
              STAGE_COLORS[stage.color] ?? STAGE_COLORS.neutral
            )}
            aria-hidden="true"
          />
          <h3 className="truncate text-sm font-medium">{stage.name}</h3>
          {stage.is_won && (
            <Trophy
              className="h-3.5 w-3.5 shrink-0 text-emerald-600"
              aria-label={t("leads.stage_won")}
            />
          )}
          {stage.is_lost && (
            <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-label={t("leads.stage_lost")} />
          )}
          <span className="text-muted-foreground bg-muted shrink-0 rounded-full px-1.5 text-xs tabular-nums">
            {stage.total}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onEditStage(stage)}
          className="text-muted-foreground hover:text-foreground shrink-0 rounded p-1"
          aria-label={t("leads.edit_stage_named", { name: stage.name })}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        ref={setNodeRef}
        className={cn(
          "m-2 flex min-h-32 flex-1 flex-col gap-2 rounded-md border border-dashed p-2 transition-colors",
          isOver ? "border-primary bg-primary/5" : "border-transparent"
        )}
      >
        <SortableContext items={leadIds} strategy={verticalListSortingStrategy}>
          {stage.leads.map((lead) => (
            <LeadCard key={lead.id} lead={lead} onOpen={onOpenLead} />
          ))}
        </SortableContext>

        {stage.leads.length === 0 && (
          <p className="text-muted-foreground px-2 py-6 text-center text-xs">
            {t("leads.stage_empty")}
          </p>
        )}

        {/* Say so when the column is truncated, rather than quietly showing a
            slice as if it were everything. */}
        {truncated > 0 && (
          <p className="text-muted-foreground px-2 py-1 text-center text-xs">
            {t("leads.more_in_stage", { count: truncated })}
          </p>
        )}
      </div>
    </div>
  )
}
