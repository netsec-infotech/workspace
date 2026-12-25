import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { emitDomainEvent } from "@/lib/bus"

const querySchema = z.object({
  status: z.string().optional(),
  gateway: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

const PER_PAGE = 20

export const GET = handler(async (req) => {
  await requirePermission("view_subscriptions")

  const q = parseQuery(req, querySchema)
  const page = q.page ?? 1

  const where: Prisma.SubscriptionWhereInput = {}
  if (q.status) where.status = q.status
  if (q.gateway) where.gateway = q.gateway

  const [total, subscriptions] = await Promise.all([
    prisma.subscription.count({ where }),
    prisma.subscription.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        plan: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { created_at: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
  ])

  return ok({
    data: subscriptions.map((s) => ({
      id: s.id,
      user: s.user,
      plan: s.plan,
      status: s.status,
      gateway: s.gateway,
      gateway_subscription_id: s.gateway_subscription_id,
      starts_at: s.starts_at?.toISOString() ?? null,
      ends_at: s.ends_at?.toISOString() ?? null,
      renews_at: s.renews_at?.toISOString() ?? null,
      created_at: s.created_at.toISOString(),
    })),
    total,
    page,
    perPage: PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / PER_PAGE)),
  })
})

/**
 * POST /api/admin/subscriptions — manually create a subscription (gateway
 * "manual"), e.g. for comped or offline-paid customers. Ends any subscription
 * currently granting the user access. Port of SubscriptionController::store.
 */
const storeSchema = z
  .object({
    user_id: z.coerce.number().int().positive(),
    plan_id: z.coerce.number().int().positive(),
    billing_cycle: z.enum(["month", "year"]),
    status: z.enum(["active", "trialing"]),
    starts_at: z.coerce.date().optional().nullable(),
    ends_at: z.coerce.date().optional().nullable(),
    trial_ends_at: z.coerce.date().optional().nullable(),
  })
  .refine((v) => v.status !== "trialing" || v.trial_ends_at != null, {
    message: "A trial end date is required for trialing subscriptions.",
    path: ["trial_ends_at"],
  })
  .refine((v) => !v.starts_at || !v.ends_at || v.ends_at > v.starts_at, {
    message: "End date must be after the start date.",
    path: ["ends_at"],
  })

export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_subscriptions")
  guardDemo()

  const body = await parseBody(req, storeSchema)

  const user = await prisma.user.findUnique({ where: { id: body.user_id } })
  if (!user) return fail("Selected user does not exist.", 422)
  const plan = await prisma.plan.findUnique({ where: { id: body.plan_id } })
  if (!plan) return fail("Selected plan does not exist.", 422)

  const now = new Date()

  const subscription = await prisma.$transaction(async (tx) => {
    // End any subscription currently granting access.
    await tx.subscription.updateMany({
      where: { user_id: user.id, status: { in: ["active", "trialing"] } },
      data: { status: "canceled", ends_at: now },
    })

    const sub = await tx.subscription.create({
      data: {
        user_id: user.id,
        plan_id: plan.id,
        billing_cycle: body.billing_cycle,
        status: body.status,
        starts_at: body.starts_at ?? now,
        ends_at: body.ends_at ?? null,
        gateway: "manual",
        gateway_subscription_id: null,
        trial_ends_at: body.status === "trialing" ? body.trial_ends_at ?? null : null,
      },
    })

    await tx.auditLog.create({
      data: {
        actor_admin_id: admin.id,
        user_id: user.id,
        action: "subscription.manual_created",
        auditable_type: "Subscription",
        auditable_id: sub.id,
        new_values: {
          user_id: user.id,
          user_email: user.email,
          plan_id: plan.id,
          plan_name: plan.name,
          billing_cycle: sub.billing_cycle,
          status: sub.status,
        },
      },
    })

    return sub
  })

  // Fire SubscriptionStarted (welcome email / listeners) — never blocks the write.
  await emitDomainEvent("subscription.started", {
    workspace_id: user.workspace_id,
    subscription_id: subscription.id,
    user_id: user.id,
    plan_id: plan.id,
    status: subscription.status,
    gateway: "manual",
  })

  return created({
    subscription: {
      id: subscription.id,
      user_id: subscription.user_id,
      plan_id: subscription.plan_id,
      billing_cycle: subscription.billing_cycle,
      status: subscription.status,
      starts_at: subscription.starts_at?.toISOString() ?? null,
      ends_at: subscription.ends_at?.toISOString() ?? null,
      trial_ends_at: subscription.trial_ends_at?.toISOString() ?? null,
      gateway: subscription.gateway,
    },
  })
})
