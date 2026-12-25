import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery, parseBody, ok, created } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { effectivePlanFallback } from "@/modules/admin/clients"

const createSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email().max(255).optional().or(z.literal("")).nullable(),
  phone: z.string().max(64).optional().nullable(),
  address: z.string().optional().nullable(),
  status: z.enum(["active", "inactive"]).default("active"),
  // Left empty → inherit the platform default currency (ClientController@store).
  base_currency: z.string().max(10).optional().nullable(),
  currency_symbol: z.string().max(16).optional().nullable(),
  currency_position: z.enum(["before", "after"]).optional().nullable().or(z.literal("")),
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("create_clients")
  guardDemo()
  const data = await parseBody(req, createSchema)

  // Laravel stores NULL and resolves the platform default at read time; the
  // port's columns are NOT NULL, so the default currency is resolved here.
  const platform =
    !data.base_currency || !data.currency_symbol
      ? await prisma.currency.findFirst({ where: { is_default: true } })
      : null
  const base_currency = data.base_currency || platform?.code || "USD"
  const currency_symbol =
    data.currency_symbol ||
    (await prisma.currency.findUnique({ where: { code: base_currency } }))?.symbol ||
    platform?.symbol ||
    "$"

  const client = await prisma.client.create({
    data: {
      name: data.name,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      status: data.status,
      base_currency,
      currency_symbol,
      currency_position: data.currency_position || "before",
    },
  })
  await logAdmin(admin, "client.created", { type: "Client", id: client.id, meta: { name: client.name } }, req)
  return created({ id: client.id })
})

const querySchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

const PER_PAGE = 20

export const GET = handler(async (req) => {
  await requirePermission("view_clients")

  const q = parseQuery(req, querySchema)
  const page = q.page ?? 1

  const where: Prisma.ClientWhereInput = q.search
    ? {
        OR: [
          { name: { contains: q.search } },
          { email: { contains: q.search } },
        ],
      }
    : {}

  const [total, clients] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      include: {
        subscriptions: {
          where: { status: "active" },
          include: { plan: { select: { name: true } } },
          orderBy: { id: "desc" },
          take: 1,
        },
      },
      orderBy: { name: "asc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
  ])
  const fallbackPlans = await effectivePlanFallback(clients.filter((c) => !c.subscriptions[0]).map((c) => c.id))

  // User & workspace counts (Client → User/Workspace is via client_id; no back-relation in schema).
  const clientIds = clients.map((c) => c.id)
  const [userCounts, wsCounts] = await Promise.all([
    prisma.user.groupBy({
      by: ["client_id"],
      where: { client_id: { in: clientIds } },
      _count: { _all: true },
    }),
    prisma.workspace.groupBy({
      by: ["client_id"],
      where: { client_id: { in: clientIds } },
      _count: { _all: true },
    }),
  ])
  const userCount = new Map(userCounts.map((c) => [c.client_id, c._count._all]))
  const wsCount = new Map(wsCounts.map((c) => [c.client_id, c._count._all]))

  return ok({
    data: clients.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      status: c.status,
      users_count: userCount.get(c.id) ?? 0,
      workspaces_count: wsCount.get(c.id) ?? 0,
      plan: c.subscriptions[0]?.plan
        ? { name: c.subscriptions[0].plan.name }
        : fallbackPlans.has(c.id)
          ? { name: fallbackPlans.get(c.id)! }
          : null,
      created_at: c.created_at.toISOString(),
    })),
    total,
    page,
    perPage: PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / PER_PAGE)),
  })
})
