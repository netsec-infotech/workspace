"use client"

import { useCallback, useId, useState, useTransition } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  Plus,
  SlidersHorizontal,
  RefreshCw,
  Search,
  LayoutGrid,
  AlarmClock,
} from "lucide-react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { cn } from "@/lib/utils"
import { LeadCardView } from "./lead-card"
import { LeadDetailModal } from "./lead-detail-modal"
import { ScoringModal } from "./scoring-modal"
import { StageColumn } from "./stage-column"
import { StageModal } from "./stage-modal"
import { findStageOfLead, isNoOpDrop, previewMove, resolveDrop } from "./pipeline-dnd"
import type {
  BoardFilters,
  BoardLead,
  BoardStage,
  LeadDetail,
  ScoringPayload,
  ScoreBand,
} from "./pipeline-types"

const BANDS: ScoreBand[] = ["hot", "warm", "cold"]

/** Label keys per score band — Pipeline.jsx resolves leads.band_<band>. */
const BAND_LABEL_KEYS: Record<ScoreBand, string> = {
  hot: "leads.band_hot",
  warm: "leads.band_warm",
  cold: "leads.band_cold",
}

/**
 * Board columns stretch to the height of the fullest one, so a column droppable
 * can be thousands of pixels tall. closestCorners averages the distance between
 * all four corners of the dragged card and all four of each droppable, so a tall
 * column's far-off bottom corners inflate its score until every neighbouring card
 * outranks it — the drop target then never leaves the source column.
 *
 * Whichever column the pointer is actually inside is the honest answer, so ask
 * that first. rectIntersection covers a drag past the board edge, and
 * closestCorners is the last resort for the keyboard sensor, which has no pointer.
 * (Laravel Pipeline.jsx:38-47)
 */
const collisionDetectionStrategy: CollisionDetection = (args) => {
  const pointer = pointerWithin(args)
  if (pointer.length > 0) return pointer

  const intersections = rectIntersection(args)
  return intersections.length > 0 ? intersections : closestCorners(args)
}

export function PipelineClient({
  stages,
  colors,
  filters,
  scoring,
  activityTypes,
  callOutcomes,
  boardTotal,
  hotTotal,
  leadDetail,
}: {
  stages: BoardStage[]
  colors: readonly string[]
  filters: BoardFilters
  scoring: ScoringPayload
  activityTypes: readonly string[]
  callOutcomes: readonly string[]
  boardTotal: number
  hotTotal: number
  /** Column cap, kept for the page contract; the column itself says how many more it hides. */
  perColumn?: number
  leadDetail: LeadDetail | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  // Stable accessibility ids so the server and client render the same markup.
  const dndId = useId()

  // Mirrored locally so a drag repaints instantly instead of waiting on the
  // round trip. Re-synced during render rather than in an effect so the stale
  // board is never painted first.
  const [board, setBoard] = useState(stages)
  const [syncedStages, setSyncedStages] = useState(stages)
  if (stages !== syncedStages) {
    setSyncedStages(stages)
    setBoard(stages)
  }

  const [search, setSearch] = useState(filters.search ?? "")
  const [activeLead, setActiveLead] = useState<BoardLead | null>(null)
  // Where the card started, so a drop back in the same slot is not a move.
  const [dragOrigin, setDragOrigin] = useState<{ stageId: number; index: number } | null>(null)
  const [editingStage, setEditingStage] = useState<BoardStage | null | undefined>(undefined)
  const [showScoring, setShowScoring] = useState(false)
  // True only between clicking a card and its detail arriving. A ?lead= that
  // resolves to nothing (deleted, or another workspace's id) must leave the
  // modal closed — Laravel returns leadDetail: null — not spin forever.
  const [openingLead, setOpeningLead] = useState(false)

  // Laravel Pipeline.jsx:71-76 — a few pixels of travel (or a short press on
  // touch) before a drag starts, so clicking a card to open it still works.
  // Keyboard drags start from the grip button (space/enter, then arrows).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const pushParams = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString())
      mutate(next)
      const qs = next.toString()
      startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname))
    },
    [params, pathname, router]
  )

  function applyFilter(mutate: (p: URLSearchParams) => void) {
    setOpeningLead(false)
    pushParams((p) => {
      mutate(p)
      p.delete("lead")
    })
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    applyFilter((p) => {
      if (search) p.set("search", search)
      else p.delete("search")
    })
  }

  // Only the opened lead's history is fetched, and only when it's opened. The
  // ?lead= in the URL means the open card survives a refresh and can be linked.
  function openLead(lead: BoardLead) {
    setOpeningLead(true)
    pushParams((p) => p.set("lead", String(lead.id)))
  }

  function closeLead() {
    setOpeningLead(false)
    pushParams((p) => p.delete("lead"))
  }

  function handleDragStart({ active }: DragStartEvent) {
    const lead = (active.data.current?.lead as BoardLead | undefined) ?? null
    setActiveLead(lead)
    const from = findStageOfLead(board, active.id)
    setDragOrigin(
      from ? { stageId: from.id, index: from.leads.findIndex((l) => l.id === active.id) } : null
    )
  }

  // Moves the card between columns mid-drag so the board previews the drop
  // (Laravel Pipeline.jsx:97-122).
  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over) return
    setBoard((prev) => previewMove(prev, active.id, over.id))
  }

  function handleDragCancel() {
    setActiveLead(null)
    setDragOrigin(null)
  }

  /** Settle the drop optimistically, then persist (Laravel Pipeline.jsx:124-153). */
  async function handleDragEnd({ active, over }: DragEndEvent) {
    const origin = dragOrigin
    setActiveLead(null)
    setDragOrigin(null)
    if (!over) return

    const drop = resolveDrop(board, active.id, over.id)
    if (!drop) return
    if (drop.board !== board) setBoard(drop.board)

    // Dropping a card back where it already sits is not a move.
    if (isNoOpDrop(origin, drop)) return

    const res = await fetch(`/api/app/leads/pipeline/${drop.lead.id}/move`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage_id: drop.stage.id, position: drop.position }),
    })

    // The server is the authority on ordering; a rejected move must not leave
    // the optimistic position on screen.
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("leads.move_failed"))
    }
    router.refresh()
  }

  async function rescore() {
    const res = await fetch("/api/app/leads/pipeline/rescore", { method: "POST" })
    const b = await res.json().catch(() => ({}))
    if (res.ok) toast.success(b?.message || t("leads.rescore_started"))
    else toast.error(b?.message || t("leads.rescore_failed"))
  }

  const filtersActive = !filters.band && !filters.due

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("leads.pipeline_title")}
        description={t("leads.pipeline_summary", { total: boardTotal, hot: hotTotal })}
      >
        <Button variant="outline" onClick={() => router.push("/app/leads")}>
          <LayoutGrid className="mr-1.5 h-4 w-4" />
          {t("leads.view_table")}
        </Button>
        <Button variant="outline" onClick={() => setShowScoring(true)}>
          <SlidersHorizontal className="mr-1.5 h-4 w-4" />
          {t("leads.scoring_button")}
        </Button>
        <Button variant="outline" onClick={rescore}>
          <RefreshCw className="mr-1.5 h-4 w-4" />
          {t("leads.rescore_button")}
        </Button>
        <Button onClick={() => setEditingStage(null)}>
          <Plus className="mr-1.5 h-4 w-4" />
          {t("leads.new_stage")}
        </Button>
      </PageHeader>

      <PageOverview feature="lead-pipeline" />

      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submitSearch} className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("leads.search_placeholder")}
            aria-label={t("leads.search_placeholder")}
            className="w-64 pl-8"
          />
        </form>

        <div className="flex items-center gap-1">
          <FilterChip
            active={filtersActive}
            onClick={() =>
              applyFilter((p) => {
                p.delete("band")
                p.delete("due")
              })
            }
          >
            {t("leads.filter_all")}
          </FilterChip>
          {BANDS.map((band) => (
            <FilterChip
              key={band}
              active={filters.band === band}
              onClick={() =>
                applyFilter((p) => {
                  if (filters.band === band) p.delete("band")
                  else p.set("band", band)
                })
              }
            >
              {t(BAND_LABEL_KEYS[band])}
            </FilterChip>
          ))}

          <span className="bg-border mx-1 h-4 w-px" aria-hidden="true" />

          <FilterChip
            active={!!filters.due}
            onClick={() =>
              applyFilter((p) => {
                if (filters.due) p.delete("due")
                else p.set("due", "1")
              })
            }
          >
            <AlarmClock className="h-3 w-3" />
            {t("leads.filter_due")}
          </FilterChip>
        </div>
      </div>

      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {board.map((stage) => (
            <StageColumn
              key={stage.id}
              stage={stage}
              onOpenLead={openLead}
              onEditStage={setEditingStage}
            />
          ))}
        </div>

        <DragOverlay>{activeLead && <LeadCardView lead={activeLead} overlay />}</DragOverlay>
      </DndContext>

      <LeadDetailModal
        detail={leadDetail}
        stages={board}
        activityTypes={activityTypes}
        callOutcomes={callOutcomes}
        loading={openingLead && isPending && !leadDetail}
        onClose={closeLead}
        onChanged={() => router.refresh()}
      />

      <StageModal
        key={editingStage?.id ?? "new"}
        stage={editingStage}
        colors={colors}
        canDelete={board.length > 1}
        onClose={() => setEditingStage(undefined)}
        onSaved={() => router.refresh()}
      />

      <ScoringModal
        open={showScoring}
        scoring={scoring}
        onClose={() => setShowScoring(false)}
        onSaved={() => router.refresh()}
      />
    </div>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground hover:bg-accent"
      )}
    >
      {children}
    </button>
  )
}
