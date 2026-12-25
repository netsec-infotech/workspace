import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { isTruthyFlag } from "@/modules/shared/import-normalizer"

const ALLOWED_FIELDS = [
  "phone_e164",
  "email",
  "first_name",
  "last_name",
  "country",
  "language",
  "source",
  "opt_in_whatsapp",
  "opt_in_sms",
  "opt_in_email",
  "created_at",
  "last_seen_at",
] as const

const DATE_FIELDS = new Set(["created_at", "last_seen_at"])
const BOOL_FIELDS = new Set(["opt_in_whatsapp", "opt_in_sms", "opt_in_email"])

export interface SegmentRule {
  field: string
  operator: string
  value?: unknown
}
export interface SegmentRules {
  combinator?: "AND" | "OR"
  conditions?: SegmentRule[]
}

const NULL_OPERATORS = new Set(["is_null", "is_not_null"])
const EQUALITY_OPERATORS = new Set(["=", "!="])
const COMPARISON_OPERATORS = new Set(["<", ">", "<=", ">="])
const LIKE_OPERATORS = new Set(["like", "not_like"])

function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "boolean") return null
  const date = value instanceof Date ? value : new Date(value as string | number)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Why a condition cannot be evaluated, or null when it is fine. Laravel hands
 * the raw value to MySQL, which coerces anything; Prisma is typed and THROWS
 * on a bad operator/value pair — so these are rejected up-front (422 on save)
 * and skipped at query time instead of surfacing as a 500.
 */
export function segmentRuleError(c: SegmentRule): string | null {
  if (!ALLOWED_FIELDS.includes(c.field as (typeof ALLOWED_FIELDS)[number])) return null // ignored, like Laravel
  const op = c.operator
  if (NULL_OPERATORS.has(op)) return null
  if (BOOL_FIELDS.has(c.field)) {
    return EQUALITY_OPERATORS.has(op)
      ? null
      : `"${c.field}" is a yes/no field and only supports = and !=.`
  }
  if (DATE_FIELDS.has(c.field)) {
    if (LIKE_OPERATORS.has(op)) return `"${c.field}" is a date field and does not support "${op}".`
    return parseDate(c.value) ? null : `"${c.field}" needs a valid date.`
  }
  if (!EQUALITY_OPERATORS.has(op) && !COMPARISON_OPERATORS.has(op) && !LIKE_OPERATORS.has(op)) {
    return `Unknown operator "${op}".`
  }
  return null
}

/** All validation errors of a rule set (empty = valid). */
export function validateSegmentRules(rules?: SegmentRules | null): string[] {
  const errors: string[] = []
  ;(rules?.conditions ?? []).forEach((c, i) => {
    const error = segmentRuleError(c)
    if (error) errors.push(`Condition ${i + 1}: ${error}`)
  })
  return errors
}

function coerce(field: string, value: unknown) {
  if (DATE_FIELDS.has(field)) return parseDate(value)
  // "1" / "yes" / "on" / "true" are all TRUE — the rule builder is a free-text
  // input and migrated Laravel rules_json stores "1" (MySQL coerced it there).
  if (BOOL_FIELDS.has(field)) return isTruthyFlag(value)
  if (value === null || value === undefined) return value
  // Remaining allowed fields are all string columns.
  return String(value)
}

function conditionToWhere(c: SegmentRule): Prisma.ContactWhereInput | null {
  if (!ALLOWED_FIELDS.includes(c.field as (typeof ALLOWED_FIELDS)[number])) return null
  // Never let an un-evaluable stored rule throw at campaign time.
  if (segmentRuleError(c)) return null
  const f = c.field
  const v = coerce(f, c.value)
  switch (c.operator) {
    case "=":
      return { [f]: v } as Prisma.ContactWhereInput
    case "!=":
      return { [f]: { not: v } } as Prisma.ContactWhereInput
    case "like":
      return { [f]: { contains: String(v ?? "") } } as Prisma.ContactWhereInput
    case "not_like":
      return { NOT: { [f]: { contains: String(v ?? "") } } } as Prisma.ContactWhereInput
    case "<":
      return { [f]: { lt: v } } as Prisma.ContactWhereInput
    case ">":
      return { [f]: { gt: v } } as Prisma.ContactWhereInput
    case "<=":
      return { [f]: { lte: v } } as Prisma.ContactWhereInput
    case ">=":
      return { [f]: { gte: v } } as Prisma.ContactWhereInput
    case "is_null":
      return { [f]: null } as Prisma.ContactWhereInput
    case "is_not_null":
      return { NOT: { [f]: null } } as Prisma.ContactWhereInput
    default:
      return null
  }
}

export function buildDynamicWhere(
  workspaceId: number,
  rules?: SegmentRules | null
): Prisma.ContactWhereInput {
  const base: Prisma.ContactWhereInput = { workspace_id: workspaceId, deleted_at: null }
  const conditions = (rules?.conditions ?? [])
    .map(conditionToWhere)
    .filter(Boolean) as Prisma.ContactWhereInput[]
  if (conditions.length === 0) return base
  if ((rules?.combinator ?? "AND") === "OR") return { ...base, OR: conditions }
  return { ...base, AND: conditions }
}

type SegmentLike = {
  id: number
  workspace_id: number
  type: string
  rules_json: unknown
}

/** Where-clause matching all contacts in a segment (static via pivot, dynamic via rules). */
export function segmentContactWhere(segment: SegmentLike): Prisma.ContactWhereInput {
  if (segment.type === "static") {
    return {
      workspace_id: segment.workspace_id,
      deleted_at: null,
      segmentPivots: { some: { segment_id: segment.id } },
    }
  }
  return buildDynamicWhere(segment.workspace_id, segment.rules_json as SegmentRules | null)
}

/** Materialise a dynamic segment into the segment_contact pivot. */
export async function materialiseSegment(segment: SegmentLike): Promise<number> {
  if (segment.type !== "dynamic") return 0
  const where = buildDynamicWhere(segment.workspace_id, segment.rules_json as SegmentRules | null)
  const matches = await prisma.contact.findMany({ where, select: { id: true } })
  const ids = matches.map((m) => m.id)

  // Atomic like Eloquent's sync(): a campaign launching concurrently must never
  // observe the segment half-empty between the delete and the re-insert.
  await prisma.$transaction(
    async (tx) => {
      await tx.segmentContact.deleteMany({ where: { segment_id: segment.id } })
      for (let i = 0; i < ids.length; i += 5000) {
        await tx.segmentContact.createMany({
          data: ids.slice(i, i + 5000).map((cid) => ({ segment_id: segment.id, contact_id: cid })),
          skipDuplicates: true,
        })
      }
      await tx.segment.update({
        where: { id: segment.id },
        data: { contact_count: ids.length },
      })
    },
    { timeout: 60_000 }
  )
  return ids.length
}
