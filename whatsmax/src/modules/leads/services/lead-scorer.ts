import { prisma } from "@/lib/db"

/**
 * Lead qualification — port of App\Modules\Leads\Services\Scoring
 * (LeadScorer / RuleBasedLeadScorer / LeadScore) plus the LeadScoringConfig
 * model's effectiveWeights()/effectiveThresholds().
 *
 * Deterministic and free — no API call per lead — and every rule reports why it
 * awarded what it did, because an unexplained number is one a salesperson will
 * not trust or act on.
 */

/**
 * Rule weights, in points. They are expected to total 100; the scorer rescales
 * them if a tenant's edits drift, so a score is always out of 100.
 *
 * Only signals the Google Places scraper actually populates are weighted:
 * whatsapp_status is deliberately absent until number validation exists to set it.
 */
export const DEFAULT_WEIGHTS = {
  has_phone: 35,
  rating: 25,
  review_volume: 25,
  has_website: 15,
} as const

export type ScoringRule = keyof typeof DEFAULT_WEIGHTS

export const SCORING_RULES = Object.keys(DEFAULT_WEIGHTS) as ScoringRule[]

/** Score at or above which a lead is hot / warm. Below warm is cold. */
export const DEFAULT_THRESHOLDS = { hot: 70, warm: 40 } as const

/** review_count that counts as maximum credibility; scaled logarithmically below it. */
export const REVIEW_SATURATION = 200

export type ScoreBand = "hot" | "warm" | "cold"

export interface ScoreBreakdownRow {
  rule: ScoringRule
  points: number
  max: number
  detail: string
}

export interface LeadScore {
  score: number
  band: ScoreBand
  breakdown: ScoreBreakdownRow[]
}

export interface ScoringSettings {
  weights: Record<ScoringRule, number>
  thresholds: { hot: number; warm: number }
}

/** Signals the scorer reads. Kept structural so callers can pass a partial select. */
export interface ScorableLead {
  phone: string | null
  website: string | null
  rating: unknown
  review_count: number
}

function toInt(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

/**
 * Normalise a stored config into usable weights. Intersecting with the defaults
 * means a stale key from an older release can't inject a rule the scorer no
 * longer knows how to compute.
 */
export function effectiveWeights(stored: unknown): Record<ScoringRule, number> {
  const raw = (stored ?? {}) as Record<string, unknown>
  const weights = {} as Record<ScoringRule, number>
  for (const rule of SCORING_RULES) {
    weights[rule] =
      raw[rule] === undefined ? DEFAULT_WEIGHTS[rule] : Math.max(0, toInt(raw[rule], 0))
  }
  const total = SCORING_RULES.reduce((sum, r) => sum + weights[r], 0)
  return total === 0 ? { ...DEFAULT_WEIGHTS } : weights
}

export function effectiveThresholds(stored: unknown): { hot: number; warm: number } {
  const raw = (stored ?? {}) as Record<string, unknown>
  const hot = toInt(raw.hot, DEFAULT_THRESHOLDS.hot)
  // A warm bar above the hot bar would make "warm" unreachable.
  const warm = Math.min(toInt(raw.warm, DEFAULT_THRESHOLDS.warm), hot)
  return { hot, warm }
}

/** Read a workspace's scoring settings, falling back to the defaults. */
export async function scoringSettingsFor(workspaceId: number): Promise<ScoringSettings> {
  const config = await prisma.leadScoringConfig.findUnique({
    where: { workspace_id: workspaceId },
  })
  return {
    weights: effectiveWeights(config?.weights),
    thresholds: effectiveThresholds(config?.thresholds),
  }
}

/** @returns ratio 0-1 and a human reason */
type RuleResult = [number, string]

function hasPhone(lead: ScorableLead): RuleResult {
  return lead.phone
    ? [1, "Phone number available"]
    : [0, "No phone number — cannot be messaged"]
}

function ratingRule(lead: ScorableLead): RuleResult {
  const rating = Number(lead.rating ?? 0)
  if (!Number.isFinite(rating) || rating <= 0) return [0, "No Google rating"]
  return [Math.min(1, rating / 5), `Rated ${rating.toFixed(1)} / 5 on Google`]
}

/**
 * Review count scales logarithmically: the gap between 0 and 20 reviews says far
 * more about a business than the gap between 180 and 200.
 */
function reviewVolume(lead: ScorableLead): RuleResult {
  const count = Number(lead.review_count ?? 0)
  if (!Number.isFinite(count) || count <= 0) return [0, "No Google reviews"]
  const ratio = Math.min(1, Math.log10(count + 1) / Math.log10(REVIEW_SATURATION + 1))
  return [ratio, `${count} Google review${count === 1 ? "" : "s"}`]
}

function hasWebsite(lead: ScorableLead): RuleResult {
  return lead.website ? [1, "Has a website"] : [0, "No website listed"]
}

const RULES: Record<ScoringRule, (lead: ScorableLead) => RuleResult> = {
  has_phone: hasPhone,
  rating: ratingRule,
  review_volume: reviewVolume,
  has_website: hasWebsite,
}

function band(score: number, thresholds: { hot: number; warm: number }): ScoreBand {
  if (score >= thresholds.hot) return "hot"
  if (score >= thresholds.warm) return "warm"
  return "cold"
}

/**
 * Score one lead against a workspace's settings. Weights are rescaled to total
 * 100 so a tenant whose edits sum to 80 (or 150) still gets comparable 0-100
 * scores.
 */
export function scoreLead(lead: ScorableLead, settings: ScoringSettings): LeadScore {
  const totalWeight = SCORING_RULES.reduce((sum, r) => sum + settings.weights[r], 0)
  const breakdown: ScoreBreakdownRow[] = []
  let score = 0

  for (const rule of SCORING_RULES) {
    const [ratio, detail] = RULES[rule](lead)
    const max = Math.round((settings.weights[rule] / totalWeight) * 100)
    const points = Math.round(ratio * max)
    score += points
    breakdown.push({ rule, points, max, detail })
  }

  const clamped = Math.min(100, Math.max(0, Math.round(score)))
  return { score: clamped, band: band(clamped, settings.thresholds), breakdown }
}
