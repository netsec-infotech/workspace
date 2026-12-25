/** Shared shapes for the lead pipeline board. Mirrors the Laravel Leads board props. */

export type ScoreBand = "hot" | "warm" | "cold"

export interface ScoreBreakdownRow {
  rule: string
  points: number
  max: number
  detail: string
}

export interface BoardLead {
  id: number
  name: string | null
  phone: string | null
  category: string | null
  website: string | null
  rating: number | null
  review_count: number
  score: number | null
  score_band: ScoreBand | null
  stage_id: number | null
  next_follow_up_at: string | null
  last_activity_at: string | null
  pushed_to_contacts: boolean
}

export interface BoardStage {
  id: number
  name: string
  color: string
  position: number
  is_won: boolean
  is_lost: boolean
  total: number
  leads: BoardLead[]
}

export interface LeadActivityRow {
  id: number
  type: string
  body: string | null
  meta: Record<string, unknown> | null
  occurred_at: string
  user: { id: number; name: string | null } | null
}

export interface LeadDetail {
  lead: BoardLead & {
    email: string | null
    address: string | null
    score_breakdown: ScoreBreakdownRow[] | null
  }
  contactId: number | null
  activities: LeadActivityRow[]
}

export interface ScoringPayload {
  weights: Record<string, number>
  thresholds: { hot: number; warm: number }
  rules: string[]
}

export interface BoardFilters {
  band?: ScoreBand
  search?: string
  due?: boolean
  lead?: number
}
