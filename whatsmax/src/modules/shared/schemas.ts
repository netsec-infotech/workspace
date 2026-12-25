import { z } from "zod"

export const contactCreateSchema = z.object({
  phone_e164: z.string().max(20).trim().optional().nullable(),
  email: z.string().email().max(191).optional().or(z.literal("")).nullable(),
  first_name: z.string().max(128).optional().nullable(),
  last_name: z.string().max(128).optional().nullable(),
  country: z.string().max(4).optional().nullable(),
  language: z.string().max(8).optional().nullable(),
  opt_in_whatsapp: z.boolean().optional().default(false),
  opt_in_sms: z.boolean().optional().default(false),
  opt_in_email: z.boolean().optional().default(true),
  segment_ids: z.array(z.number().int()).optional().nullable(),
  // Port extension: tags assignable straight from the contact form.
  tag_names: z.array(z.string().trim().min(1).max(64)).max(20).optional().nullable(),
})
export type ContactCreateInput = z.infer<typeof contactCreateSchema>

export const contactUpdateSchema = z.object({
  first_name: z.string().max(128).optional().nullable(),
  last_name: z.string().max(128).optional().nullable(),
  email: z.string().email().max(191).optional().or(z.literal("")).nullable(),
  phone_e164: z.string().max(20).optional().nullable(),
  country: z.string().max(4).optional().nullable(),
  language: z.string().max(8).optional().nullable(),
  opt_in_whatsapp: z.boolean().optional(),
  opt_in_sms: z.boolean().optional(),
  opt_in_email: z.boolean().optional(),
  custom_fields: z.record(z.string(), z.unknown()).optional().nullable(),
  segment_ids: z.array(z.number().int()).optional().nullable(),
  tag_names: z.array(z.string().trim().min(1).max(64)).max(20).optional().nullable(),
})
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>

export const bulkDeleteSchema = z.object({
  uuids: z.array(z.string().uuid()).min(1).max(500),
})

const uuidList = z.array(z.string().uuid()).min(1).max(500)

/** ContactController::bulkTags validation. */
export const bulkTagsSchema = z.object({
  uuids: uuidList,
  action: z.enum(["add", "remove"]),
  tag_names: z.array(z.string().max(64)).min(1).max(20),
})

/** ContactController::bulkSegments validation. */
export const bulkSegmentsSchema = z.object({
  uuids: uuidList,
  action: z.enum(["add", "remove"]),
  segment_ids: z.array(z.number().int()).min(1).max(20),
})

/**
 * CSV wizard chunk (ContactController::importRows): rows are free-form
 * records keyed by canonical field name or raw CSV header; max 500 per chunk.
 */
export const IMPORT_CHUNK_MAX = 500
export const wizardImportSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(IMPORT_CHUNK_MAX),
  tag_names: z.array(z.string().max(64)).max(20).optional().nullable(),
  segment_ids: z.array(z.number().int()).max(20).optional().nullable(),
})

/** Legacy single-request JSON import on POST /contacts/import (same row shape, bigger cap). */
export const legacyImportSchema = wizardImportSchema.extend({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(10000),
  source: z.string().max(64).optional(),
})

/** Bulk-import grid (ContactController::bulkStore): max 500 rows. */
export const gridImportSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().max(255).optional().nullable(),
        phone_e164: z.string().max(20).optional().nullable(),
        tag_id: z.number().int().optional().nullable(),
        segment_id: z.number().int().optional().nullable(),
      })
    )
    .max(500),
})

/** @deprecated kept for backward compatibility — use gridImportSchema / wizardImportSchema. */
export const importRowsSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().max(255).optional().nullable(),
        phone_e164: z.string().max(20).optional().nullable(),
        email: z.string().max(191).optional().nullable(),
        tag_id: z.number().int().optional().nullable(),
        segment_id: z.number().int().optional().nullable(),
      })
    )
    .min(1)
    .max(5000),
  source: z.string().optional(),
})

export const tagCreateSchema = z.object({
  name: z.string().min(1).max(64),
  color: z.string().max(16).optional().default("#6366f1"),
})

const ruleConditionSchema = z.object({
  field: z.string(),
  operator: z.enum([
    "=",
    "!=",
    "like",
    "not_like",
    "<",
    ">",
    "<=",
    ">=",
    "is_null",
    "is_not_null",
  ]),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
})

export const segmentRulesSchema = z.object({
  combinator: z.enum(["AND", "OR"]).default("AND"),
  conditions: z.array(ruleConditionSchema).default([]),
})

export const segmentCreateSchema = z.object({
  name: z.string().min(1).max(128),
  type: z.enum(["static", "dynamic"]).default("static"),
  rules_json: segmentRulesSchema.optional().nullable(),
})

// `type` is immutable after creation (SegmentController::update only validates
// name + rules_json) — flipping it would orphan pivot rows / rules.
export const segmentUpdateSchema = segmentCreateSchema.omit({ type: true }).partial()

export const attachContactsSchema = z.object({
  contact_ids: z.array(z.number().int()).min(1).max(1000),
})
