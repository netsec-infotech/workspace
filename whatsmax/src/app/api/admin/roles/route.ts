import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

export const roleSchema = z.object({
  name: z.string().trim().min(1).max(255),
  key: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Z][A-Z0-9_]*$/, "Use uppercase letters, numbers and underscores (e.g. SUPPORT_AGENT)."),
  description: z.string().max(500).optional().nullable(),
  permission_ids: z.array(z.number().int()).default([]),
})

export const GET = handler(async () => {
  await requirePermission(["view_admin_roles", "manage_admin_roles"])

  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      orderBy: { name: "asc" },
      include: {
        rolePermissions: { select: { permission_id: true } },
        _count: { select: { adminRoles: true, rolePermissions: true } },
      },
    }),
    prisma.permission.findMany({ orderBy: [{ category: "asc" }, { key: "asc" }] }),
  ])

  return ok({
    roles: roles.map((r) => ({
      id: r.id,
      name: r.name,
      key: r.key,
      description: r.description,
      is_system: r.is_system,
      permissions_count: r._count.rolePermissions,
      admins_count: r._count.adminRoles,
      permission_ids: r.rolePermissions.map((rp) => rp.permission_id),
    })),
    permissions: permissions.map((p) => ({
      id: p.id,
      key: p.key,
      name: p.name,
      category: p.category,
      description: p.description,
    })),
  })
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const data = await parseBody(req, roleSchema)

  const exists = await prisma.role.findUnique({ where: { key: data.key } })
  if (exists) return fail("A role with that key already exists.", 422)

  const validIds = await validPermissionIds(data.permission_ids)

  const role = await prisma.role.create({
    data: {
      name: data.name,
      key: data.key,
      description: data.description ?? null,
      is_system: false,
      rolePermissions: { create: validIds.map((permission_id) => ({ permission_id })) },
    },
  })

  await logAdmin(admin, "role.created", { type: "Role", id: role.id, meta: { key: role.key, name: role.name } }, req)
  return created({ id: role.id })
})

export async function validPermissionIds(ids: number[]): Promise<number[]> {
  if (ids.length === 0) return []
  const rows = await prisma.permission.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  })
  return rows.map((r) => r.id)
}
