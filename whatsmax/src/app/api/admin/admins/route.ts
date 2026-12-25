import { z } from "zod"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { handler, parseBody, parseQuery, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import {
  ADMINS_PER_PAGE,
  adminCreateSchema,
  adminSearchWhere,
  assertMayGrantRoles,
  validRoleIdsFor,
} from "./_shared"

const querySchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

/** AdminUserController@index: search on name/email, newest first, 15 per page. */
export const GET = handler(async (req) => {
  await requirePermission("view_admins")
  const q = parseQuery(req, querySchema)
  const page = q.page ?? 1
  const where = adminSearchWhere(q.search)

  const [total, admins, roles] = await Promise.all([
    prisma.adminUser.count({ where }),
    prisma.adminUser.findMany({
      where,
      orderBy: { created_at: "desc" },
      include: { adminRoles: { include: { role: { select: { id: true, key: true, name: true } } } } },
      skip: (page - 1) * ADMINS_PER_PAGE,
      take: ADMINS_PER_PAGE,
    }),
    prisma.role.findMany({ orderBy: { name: "asc" }, select: { id: true, key: true, name: true } }),
  ])

  return ok({
    admins: admins.map((a) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      status: a.status,
      roles: a.adminRoles.map((ar) => ar.role),
      created_at: a.created_at.toISOString(),
    })),
    roles,
    total,
    page,
    perPage: ADMINS_PER_PAGE,
    lastPage: Math.max(1, Math.ceil(total / ADMINS_PER_PAGE)),
  })
})

export const POST = handler(async (req) => {
  const current = await requirePermission("create_admins")
  guardDemo()
  const data = await parseBody(req, adminCreateSchema)

  const exists = await prisma.adminUser.findUnique({ where: { email: data.email } })
  if (exists) {
    return fail("An admin with that email already exists.", 422, {
      errors: { email: ["The email has already been taken."] },
    })
  }

  const validRoleIds = await validRoleIdsFor(data.role_ids)
  await assertMayGrantRoles(current.id, validRoleIds)
  const hashed = await bcrypt.hash(data.password, 12)

  const admin = await prisma.adminUser.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashed,
      status: data.status,
      adminRoles: { create: validRoleIds.map((role_id) => ({ role_id })) },
    },
  })

  await logAdmin(
    current,
    "admin.created",
    { type: "AdminUser", id: admin.id, meta: { email: admin.email, role_ids: validRoleIds } },
    req
  )
  return created({ id: admin.id })
})
