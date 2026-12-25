import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

/**
 * Permission catalog CRUD — port of Admin\PermissionController.
 *
 * Roles are assigned permissions through /api/admin/roles; this endpoint edits
 * the catalog those assignments draw from.
 */

export const permissionSchema = z.object({
  // Snake-case keys only: they are compared literally by the RBAC checks.
  key: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, numbers and underscores."),
  name: z.string().trim().min(1).max(255),
  category: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
})

export const GET = handler(async () => {
  await requirePermission(["view_admin_roles", "manage_admin_roles"])
  const permissions = await prisma.permission.findMany({
    orderBy: [{ category: "asc" }, { key: "asc" }],
    include: { _count: { select: { rolePermissions: true } } },
  })
  return ok(
    permissions.map((p) => ({
      id: p.id,
      key: p.key,
      name: p.name,
      category: p.category,
      description: p.description,
      roles_count: p._count.rolePermissions,
    }))
  )
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const data = await parseBody(req, permissionSchema)

  const clash = await prisma.permission.findUnique({ where: { key: data.key } })
  if (clash) return fail("A permission with that key already exists.", 422)

  const permission = await prisma.permission.create({
    data: {
      key: data.key,
      name: data.name,
      category: data.category,
      description: data.description ?? null,
    },
  })
  await logAdmin(admin, "permission.created", { type: "Permission", id: permission.id, meta: { key: permission.key } }, req)
  return created(permission)
})
