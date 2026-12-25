import { prisma } from "@/lib/db"
import { handler, ok, notFound, forbidden, numericParam } from "@/lib/api"
import { requirePermission, isSuperAdmin, SUPER_ADMIN_ROLE_KEYS } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { otherActiveSuperAdmins } from "../../_shared"

type Ctx = { params: Promise<{ id: string }> }

/** Quick ACTIVE ⇄ INACTIVE switch — mirrors AdminUserController@toggleStatus. */
export const POST = handler(async (req, ctx: Ctx) => {
  const current = await requirePermission("update_admins")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Admin")

  if (current.id === id) throw forbidden("You cannot deactivate yourself.")

  const admin = await prisma.adminUser.findUnique({
    where: { id },
    include: { adminRoles: { include: { role: { select: { key: true } } } } },
  })
  if (!admin) throw notFound("Admin not found.")

  const targetIsSuper = admin.adminRoles.some((ar) => SUPER_ADMIN_ROLE_KEYS.includes(ar.role.key))
  if (targetIsSuper && !(await isSuperAdmin(current.id))) {
    throw forbidden("Only a Super Admin can edit a Super Admin.")
  }

  const next = admin.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
  if (next === "INACTIVE" && targetIsSuper && (await otherActiveSuperAdmins(id)) === 0) {
    throw forbidden("Cannot deactivate the last active Super Admin.")
  }

  await prisma.adminUser.update({ where: { id }, data: { status: next } })
  await logAdmin(current, "admin.status_toggled", { type: "AdminUser", id, meta: { email: admin.email, status: next } }, req)
  return ok({ id, status: next })
})
