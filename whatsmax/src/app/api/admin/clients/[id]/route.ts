import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"

type Ctx = { params: Promise<{ id: string }> }

/** Returns the client's users (used by the Manage Users modal). */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requirePermission("view_clients")
  const id = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw notFound("Client not found.")

  const users = await prisma.user.findMany({
    where: { client_id: id },
    orderBy: { created_at: "asc" },
    select: { id: true, name: true, email: true, client_role: true, status: true, created_at: true },
  })
  return ok({
    client: { id: client.id, name: client.name },
    users: users.map((u) => ({ ...u, created_at: u.created_at.toISOString() })),
  })
})

const updateSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email().max(255).optional().or(z.literal("")).nullable(),
  phone: z.string().max(64).optional().nullable(),
  address: z.string().optional().nullable(),
  status: z.enum(["active", "inactive"]),
  // Blank = keep the current value (Laravel: nullable, inherits the platform default).
  base_currency: z.string().max(10).optional().nullable(),
  currency_symbol: z.string().max(16).optional().nullable(),
  currency_position: z.enum(["before", "after"]).optional().nullable().or(z.literal("")),
})

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_clients")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw notFound("Client not found.")

  const data = await parseBody(req, updateSchema)
  const updated = await prisma.client.update({
    where: { id },
    data: {
      name: data.name,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      status: data.status,
      ...(data.base_currency ? { base_currency: data.base_currency } : {}),
      ...(data.currency_symbol ? { currency_symbol: data.currency_symbol } : {}),
      ...(data.currency_position ? { currency_position: data.currency_position } : {}),
    },
  })
  await logAdmin(admin, "client.updated", { type: "Client", id, meta: { name: updated.name } }, req)
  return ok({ ok: true })
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("delete_clients")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw notFound("Client not found.")
  await prisma.client.delete({ where: { id } })
  await logAdmin(admin, "client.deleted", { meta: { name: client.name } }, req)
  return noContent()
})
