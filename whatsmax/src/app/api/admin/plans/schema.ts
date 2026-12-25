import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export const planCreateSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().max(64).optional().or(z.literal("")),
  description: z.string().max(1000).nullable().optional(),
  // validatePlan(): strtoupper(trim(currency_code))
  currency_code: z.string().trim().min(1).max(10).transform((v) => v.toUpperCase()),
  monthly_price_cents: z.coerce.number().int().min(0),
  yearly_price_cents: z.coerce.number().int().min(0).nullable().optional(),
  trial_days: z.coerce.number().int().min(0).max(365).default(0),
  stripe_monthly_id: z.string().trim().max(255).nullable().optional(),
  stripe_yearly_id: z.string().trim().max(255).nullable().optional(),
  features: z.array(z.string().max(500)).default([]),
  limits: z.record(z.string(), z.coerce.number().int().min(0).nullable()).nullable().optional(),
  featured: z.boolean().default(false),
  popular: z.boolean().default(false),
  white_label_enabled: z.boolean().default(false),
  enabled: z.boolean().default(true),
  sort_order: z.coerce.number().int().min(0).optional(),
})

export type PlanInput = z.infer<typeof planCreateSchema>

/** Map validated input to Prisma plan attributes (mirrors PlanController::mapValidatedToAttributes). */
export function mapPlanToData(input: PlanInput): Prisma.PlanCreateInput {
  const monthly = input.monthly_price_cents
  return {
    name: input.name,
    slug: input.slug?.trim() || slugify(input.name),
    description: input.description ?? null,
    currency_code: input.currency_code,
    price_cents: monthly,
    interval: "month",
    monthly_price_cents: monthly,
    yearly_price_cents:
      input.yearly_price_cents === undefined || input.yearly_price_cents === null
        ? null
        : input.yearly_price_cents,
    trial_days: input.trial_days ?? 0,
    stripe_monthly_id: input.stripe_monthly_id || null,
    stripe_yearly_id: input.stripe_yearly_id || null,
    features: (input.features ?? []) as Prisma.InputJsonValue,
    limits: (input.limits ?? undefined) as Prisma.InputJsonValue | undefined,
    featured: input.featured ?? false,
    popular: input.popular ?? false,
    white_label_enabled: input.white_label_enabled ?? false,
    enabled: input.enabled ?? true,
    ...(input.sort_order !== undefined ? { sort_order: input.sort_order } : {}),
  }
}

function invalid(field: string, message: string) {
  return new HttpError(422, "Validation failed.", { errors: { [field]: [message] } })
}

/**
 * The two database-backed rules of PlanController::validatePlan():
 * `Rule::exists('currencies','code')` and `unique:plans,slug[,id]`. Both answer
 * 422 with a field error instead of surfacing as a Prisma P2002/500.
 */
export async function assertPlanRules(input: PlanInput, slug: string, ignoreId?: number): Promise<void> {
  const currency = await prisma.currency.findUnique({ where: { code: input.currency_code } })
  if (!currency) throw invalid("currency_code", "The selected currency code is invalid.")

  const clash = await prisma.plan.findFirst({
    where: { slug, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
    select: { id: true },
  })
  if (clash) throw invalid("slug", "The slug has already been taken.")
}
