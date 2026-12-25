import { arrayMove } from "@dnd-kit/sortable"
import type { BoardLead, BoardStage } from "./pipeline-types"

/**
 * Pure board arithmetic for the pipeline kanban's drag-and-drop.
 *
 * Kept free of React and DOM so it can be unit tested. Mirrors the handlers in
 * Laravel `Pages/Leads/Pipeline.jsx` (resolveTarget, handleDragOver,
 * handleDragEnd): each column is a droppable whose id is `stage-<id>`, each
 * card is a sortable whose id is the lead id.
 */

/** dnd-kit's UniqueIdentifier, without importing the core package here. */
export type DndId = string | number

const STAGE_PREFIX = "stage-"

/** Droppable id for a column (Laravel StageColumn.jsx:18). */
export function stageDroppableId(stageId: number): string {
  return `${STAGE_PREFIX}${stageId}`
}

/** The stage id encoded in a column droppable id, or null for a card id. */
export function parseStageDroppableId(id: DndId): number | null {
  if (typeof id !== "string" || !id.startsWith(STAGE_PREFIX)) return null
  const n = Number(id.slice(STAGE_PREFIX.length))
  return Number.isInteger(n) && n > 0 ? n : null
}

export function findStageOfLead(board: BoardStage[], leadId: DndId): BoardStage | undefined {
  return board.find((s) => s.leads.some((l) => l.id === leadId))
}

/**
 * The column a drag is over, whether the pointer sits on the column itself or
 * on one of its cards (Laravel Pipeline.jsx:85-90).
 */
export function resolveTargetStage(board: BoardStage[], overId: DndId): BoardStage | undefined {
  const stageId = parseStageDroppableId(overId)
  if (stageId !== null) return board.find((s) => s.id === stageId)
  return findStageOfLead(board, overId)
}

/**
 * Moves the dragged card into the column under the pointer mid-drag so the
 * board previews the drop (Laravel Pipeline.jsx:97-122). Returns the same
 * array when nothing changes so callers can skip a re-render.
 *
 * Column totals follow the card so the header count stays honest while it is
 * parked in another column; the server re-syncs them after the drop.
 */
export function previewMove(board: BoardStage[], activeId: DndId, overId: DndId): BoardStage[] {
  const from = findStageOfLead(board, activeId)
  const to = resolveTargetStage(board, overId)
  if (!from || !to || from.id === to.id) return board

  const lead = from.leads.find((l) => l.id === activeId)
  if (!lead) return board

  return board.map((stage) => {
    if (stage.id === from.id) {
      return { ...stage, leads: stage.leads.filter((l) => l.id !== activeId), total: stage.total - 1 }
    }
    if (stage.id === to.id) {
      const overIndex = stage.leads.findIndex((l) => l.id === overId)
      const insertAt = overIndex >= 0 ? overIndex : stage.leads.length
      const next = [...stage.leads]
      next.splice(insertAt, 0, lead)
      return { ...stage, leads: next, total: stage.total + 1 }
    }
    return stage
  })
}

export interface DropResolution {
  /** The column the card was released in. */
  stage: BoardStage
  /** Zero-based position to persist — the `position` the move API expects. */
  position: number
  /** The board with any same-column reorder applied. */
  board: BoardStage[]
  /** The card that was dropped. */
  lead: BoardLead
}

/**
 * Where a released card lands (Laravel Pipeline.jsx:124-140). Assumes
 * `previewMove` already parked the card in the target column during the drag,
 * which is why a drop on the column itself resolves to its last slot.
 */
export function resolveDrop(
  board: BoardStage[],
  activeId: DndId,
  overId: DndId
): DropResolution | null {
  const stage = resolveTargetStage(board, overId)
  if (!stage) return null

  const currentIndex = stage.leads.findIndex((l) => l.id === activeId)
  const overIndex = stage.leads.findIndex((l) => l.id === overId)
  const position = overIndex >= 0 ? overIndex : Math.max(0, stage.leads.length - 1)

  const lead = stage.leads[currentIndex] ?? board.flatMap((s) => s.leads).find((l) => l.id === activeId)
  if (!lead) return null

  // Reorder within the column we already previewed into.
  const reordered =
    currentIndex >= 0 && overIndex >= 0 && currentIndex !== overIndex
      ? board.map((s) =>
          s.id === stage.id ? { ...s, leads: arrayMove(s.leads, currentIndex, overIndex) } : s
        )
      : board

  return { stage, position, board: reordered, lead }
}

/**
 * True when a drop leaves the card exactly where the drag started, so the
 * move request can be skipped (the API would otherwise record a no-op move).
 */
export function isNoOpDrop(
  origin: { stageId: number; index: number } | null,
  drop: Pick<DropResolution, "stage" | "position">
): boolean {
  return origin !== null && origin.stageId === drop.stage.id && origin.index === drop.position
}
