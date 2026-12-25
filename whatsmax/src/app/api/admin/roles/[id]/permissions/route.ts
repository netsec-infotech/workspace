import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { validPermissionIds } from "../../route"

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({
  permission_ids: z.array(z.number().int()).default([]),
})

/** Set (replace) the full permission list for a role. */
export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Role")
  const role = await prisma.role.findUnique({ where: { id } })
  if (!role) throw notFound("Role not found.")

  const { permission_ids } = await parseBody(req, schema)
  const validIds = await validPermissionIds(permission_ids)

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { role_id: id } }),
    prisma.rolePermission.createMany({
      data: validIds.map((permission_id) => ({ role_id: id, permission_id })),
    }),
  ])

  await logAdmin(admin, "role.permissions_updated", { type: "Role", id, meta: { key: role.key, permission_ids: validIds } }, req)
  return ok({ id, permission_ids: validIds })
})
