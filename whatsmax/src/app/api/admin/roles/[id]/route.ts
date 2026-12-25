import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, forbidden, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

const updateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  key: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Z][A-Z0-9_]*$/, "Use uppercase letters, numbers and underscores."),
  description: z.string().max(500).optional().nullable(),
})

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Role")
  const role = await prisma.role.findUnique({ where: { id } })
  if (!role) throw notFound("Role not found.")

  const data = await parseBody(req, updateSchema)

  // System roles: key is immutable; only name/description can change.
  if (!role.is_system && data.key !== role.key) {
    const clash = await prisma.role.findFirst({ where: { key: data.key, id: { not: id } } })
    if (clash) return fail("A role with that key already exists.", 422)
  }

  const updated = await prisma.role.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description ?? null,
      ...(role.is_system ? {} : { key: data.key }),
    },
  })

  await logAdmin(admin, "role.updated", { type: "Role", id, meta: { key: updated.key, name: updated.name } }, req)
  return ok({ id: updated.id })
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Role")
  const role = await prisma.role.findUnique({
    where: { id },
    include: { _count: { select: { adminRoles: true } } },
  })
  if (!role) throw notFound("Role not found.")
  if (role.is_system) throw forbidden("System roles cannot be deleted.")
  if (role._count.adminRoles > 0)
    throw forbidden("Cannot delete a role that is assigned to admins.")

  await prisma.role.delete({ where: { id } })
  await logAdmin(admin, "role.deleted", { meta: { id, key: role.key, name: role.name } }, req)
  return noContent()
})
