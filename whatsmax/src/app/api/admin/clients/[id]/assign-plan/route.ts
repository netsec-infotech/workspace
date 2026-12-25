import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"

type Ctx = { params: Promise<{ id: string }> }

const bodySchema = z.object({
  plan_id: z.coerce.number().int(),
  billing_cycle: z.enum(["monthly", "yearly"]),
})

export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_clients")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw notFound("Client not found.")

  const body = await parseBody(req, bodySchema)
  const plan = await prisma.plan.findUnique({ where: { id: body.plan_id } })
  if (!plan) return fail("Selected plan does not exist.", 422)

  // Cancel the client's currently active subscription(s), then create the new one.
  await prisma.clientSubscription.updateMany({
    where: { client_id: id, status: "active" },
    data: { status: "cancelled", ends_at: new Date() },
  })

  const sub = await prisma.clientSubscription.create({
    data: {
      client_id: id,
      plan_id: plan.id,
      billing_cycle: body.billing_cycle,
      starts_at: new Date(),
      status: "active",
      assigned_by_admin_id: admin.id,
    },
    include: { plan: { select: { id: true, name: true } } },
  })

  await logAdmin(
    admin,
    "client.plan_assigned",
    { type: "Client", id, meta: { plan_id: plan.id, plan_name: plan.name, billing_cycle: body.billing_cycle } },
    req
  )

  return ok({
    subscription: {
      id: sub.id,
      plan: sub.plan,
      billing_cycle: sub.billing_cycle,
      status: sub.status,
      starts_at: sub.starts_at?.toISOString() ?? null,
      ends_at: sub.ends_at?.toISOString() ?? null,
    },
  })
})
