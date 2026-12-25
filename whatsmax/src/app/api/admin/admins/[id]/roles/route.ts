import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, forbidden, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { SUPER_ADMIN_ROLE_KEYS, isSuperAdmin } from "@/lib/rbac"
import { validRoleIdsFor, assertMayGrantRoles } from "../../_shared"

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({
  role_ids: z.array(z.number().int()).default([]),
})

/** Set (replace) the full role assignment for an admin. */
export const PUT = handler(async (req, ctx: Ctx) => {
  const current = await requirePermission("update_admins")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Admin")
  const admin = await prisma.adminUser.findUnique({ where: { id } })
  if (!admin) throw notFound("Admin not found.")

  const { role_ids } = await parseBody(req, schema)
  const validIds = await validRoleIdsFor(role_ids)

  // Super Admin is all-powerful: only a Super Admin may grant or revoke it, and
  // the last one can not be stripped of it (nobody could undo that).
  const superRoles = await prisma.role.findMany({
    where: { key: { in: [...SUPER_ADMIN_ROLE_KEYS] } },
    select: { id: true },
  })
  const superIds = new Set(superRoles.map((r) => r.id))
  const had = await prisma.adminRole.count({ where: { admin_user_id: id, role_id: { in: [...superIds] } } })
  const keeps = validIds.some((rid) => superIds.has(rid))
  if (had > 0 && !keeps) {
    if (!(await isSuperAdmin(current.id))) throw forbidden("Only a Super Admin can revoke the Super Admin role.")
    const others = await prisma.adminRole.count({
      where: { role_id: { in: [...superIds] }, admin_user_id: { not: id } },
    })
    if (others === 0) throw forbidden("Cannot remove the last Super Admin.")
  }
  if (had === 0) await assertMayGrantRoles(current.id, validIds)

  await prisma.$transaction([
    prisma.adminRole.deleteMany({ where: { admin_user_id: id } }),
    prisma.adminRole.createMany({
      data: validIds.map((role_id) => ({ admin_user_id: id, role_id })),
    }),
  ])

  await logAdmin(current, "admin.roles_updated", { type: "AdminUser", id, meta: { email: admin.email, role_ids: validIds } }, req)
  return ok({ id, role_ids: validIds })
})
