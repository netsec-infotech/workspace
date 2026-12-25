import { describe, it, expect } from "vitest"
import {
  findStageOfLead,
  isNoOpDrop,
  parseStageDroppableId,
  previewMove,
  resolveDrop,
  resolveTargetStage,
  stageDroppableId,
} from "@/components/leads/pipeline-dnd"
import type { BoardLead, BoardStage } from "@/components/leads/pipeline-types"

/**
 * The kanban's drag arithmetic, ported from Laravel Pages/Leads/Pipeline.jsx.
 * A wrong target or position here silently files a lead in the wrong stage,
 * so the resolution rules are pinned down without a DOM.
 */

function lead(id: number, stage_id: number): BoardLead {
  return {
    id,
    name: `Lead ${id}`,
    phone: null,
    category: null,
    website: null,
    rating: null,
    review_count: 0,
    score: null,
    score_band: null,
    stage_id,
    next_follow_up_at: null,
    last_activity_at: null,
    pushed_to_contacts: false,
  }
}

function stage(id: number, leadIds: number[], extra: Partial<BoardStage> = {}): BoardStage {
  return {
    id,
    name: `Stage ${id}`,
    color: "neutral",
    position: id,
    is_won: false,
    is_lost: false,
    total: leadIds.length,
    leads: leadIds.map((l) => lead(l, id)),
    ...extra,
  }
}

const board = () => [stage(1, [11, 12, 13]), stage(2, [21]), stage(3, [])]

describe("leads/pipeline-dnd ids", () => {
  it("round-trips a column droppable id", () => {
    expect(stageDroppableId(7)).toBe("stage-7")
    expect(parseStageDroppableId("stage-7")).toBe(7)
  })

  it("treats card ids (numbers or other strings) as not-a-column", () => {
    expect(parseStageDroppableId(12)).toBeNull()
    expect(parseStageDroppableId("12")).toBeNull()
    expect(parseStageDroppableId("stage-")).toBeNull()
    expect(parseStageDroppableId("stage-abc")).toBeNull()
  })
})

describe("leads/pipeline-dnd target resolution", () => {
  it("finds the column a lead sits in", () => {
    expect(findStageOfLead(board(), 21)?.id).toBe(2)
    expect(findStageOfLead(board(), 99)).toBeUndefined()
  })

  it("resolves a column id directly and a card id via its column", () => {
    expect(resolveTargetStage(board(), "stage-3")?.id).toBe(3)
    expect(resolveTargetStage(board(), 12)?.id).toBe(1)
    expect(resolveTargetStage(board(), "stage-42")).toBeUndefined()
  })
})

describe("leads/pipeline-dnd previewMove", () => {
  it("returns the same board when the drag stays in its column or over nothing known", () => {
    const b = board()
    expect(previewMove(b, 11, 12)).toBe(b)
    expect(previewMove(b, 11, "stage-1")).toBe(b)
    expect(previewMove(b, 11, "stage-42")).toBe(b)
    expect(previewMove(b, 99, "stage-2")).toBe(b)
  })

  it("appends the card when dragged over an empty column and moves the totals with it", () => {
    const next = previewMove(board(), 12, "stage-3")
    expect(next[0].leads.map((l) => l.id)).toEqual([11, 13])
    expect(next[0].total).toBe(2)
    expect(next[2].leads.map((l) => l.id)).toEqual([12])
    expect(next[2].total).toBe(1)
  })

  it("inserts the card before the card it is hovering in another column", () => {
    const next = previewMove(board(), 13, 21)
    expect(next[1].leads.map((l) => l.id)).toEqual([13, 21])
    expect(next[0].leads.map((l) => l.id)).toEqual([11, 12])
  })

  it("does not mutate the input board", () => {
    const b = board()
    previewMove(b, 11, "stage-2")
    expect(b[0].leads).toHaveLength(3)
    expect(b[1].leads).toHaveLength(1)
  })
})

describe("leads/pipeline-dnd resolveDrop", () => {
  it("returns null for an unknown target", () => {
    expect(resolveDrop(board(), 11, "stage-42")).toBeNull()
  })

  it("reorders within a column and reports the hovered index as the position", () => {
    const drop = resolveDrop(board(), 11, 13)
    expect(drop?.stage.id).toBe(1)
    expect(drop?.position).toBe(2)
    expect(drop?.lead.id).toBe(11)
    expect(drop?.board[0].leads.map((l) => l.id)).toEqual([12, 13, 11])
  })

  it("leaves the board untouched (same reference) when dropped on its own slot", () => {
    const b = board()
    const drop = resolveDrop(b, 12, 12)
    expect(drop?.position).toBe(1)
    expect(drop?.board).toBe(b)
  })

  it("resolves a drop on the column itself to the last slot, as previewMove parked it there", () => {
    const previewed = previewMove(board(), 11, "stage-2")
    const drop = resolveDrop(previewed, 11, "stage-2")
    expect(drop?.stage.id).toBe(2)
    expect(drop?.position).toBe(1)
    expect(drop?.board).toBe(previewed)
  })

  it("resolves a drop on an empty column to position 0", () => {
    const previewed = previewMove(board(), 11, "stage-3")
    expect(resolveDrop(previewed, 11, "stage-3")?.position).toBe(0)
  })
})

describe("leads/pipeline-dnd isNoOpDrop", () => {
  it("is true only when stage and index both match the origin", () => {
    const [s1, s2] = board()
    expect(isNoOpDrop({ stageId: 1, index: 1 }, { stage: s1, position: 1 })).toBe(true)
    expect(isNoOpDrop({ stageId: 1, index: 1 }, { stage: s1, position: 2 })).toBe(false)
    expect(isNoOpDrop({ stageId: 1, index: 0 }, { stage: s2, position: 0 })).toBe(false)
    expect(isNoOpDrop(null, { stage: s1, position: 0 })).toBe(false)
  })
})
