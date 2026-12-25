import { z } from "zod"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, forbidden, numericParam } from "@/lib/api"
import { requirePermission, isSuperAdmin, SUPER_ADMIN_ROLE_KEYS } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"
import { otherActiveSuperAdmins } from "../_shared"

type Ctx = { params: Promise<{ id: string }> }

const SUPER_ADMIN_KEYS = [...SUPER_ADMIN_ROLE_KEYS]

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    email: z.string().email().max(255),
    // Blank/omitted means "keep current password".
    password: z.string().min(8).max(255).optional().or(z.literal("")),
    password_confirmation: z.string().max(255).optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .refine((v) => !v.password || v.password === v.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password"],
  })

export const PUT = handler(async (req, ctx: Ctx) => {
  const current = await requirePermission("update_admins")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Admin")
  const admin = await prisma.adminUser.findUnique({
    where: { id },
    include: { adminRoles: { include: { role: { select: { key: true } } } } },
  })
  if (!admin) throw notFound("Admin not found.")

  const data = await parseBody(req, updateSchema)

  if (data.email !== admin.email) {
    const clash = await prisma.adminUser.findFirst({ where: { email: data.email, id: { not: id } } })
    if (clash) {
      return fail("An admin with that email already exists.", 422, {
        errors: { email: ["The email has already been taken."] },
      })
    }
  }

  const targetIsSuper = admin.adminRoles.some((ar) => SUPER_ADMIN_KEYS.includes(ar.role.key))
  if (targetIsSuper && current.id !== id && !(await isSuperAdmin(current.id))) {
    throw forbidden("Only a Super Admin can edit a Super Admin.")
  }

  if (data.status === "INACTIVE" && admin.status === "ACTIVE") {
    // AdminUserController@toggleStatus: "You cannot deactivate yourself."
    if (current.id === id) throw forbidden("You cannot deactivate yourself.")
    if (targetIsSuper && (await otherActiveSuperAdmins(id)) === 0) {
      throw forbidden("Cannot deactivate the last active Super Admin.")
    }
  }

  const passwordPatch =
    data.password && data.password.length > 0
      ? { password: await bcrypt.hash(data.password, 12) }
      : {}

  const updated = await prisma.adminUser.update({
    where: { id },
    data: { name: data.name, email: data.email, status: data.status, ...passwordPatch },
  })

  await logAdmin(
    current,
    "admin.updated",
    {
      type: "AdminUser",
      id,
      meta: { email: updated.email, status: updated.status, password_changed: Boolean(passwordPatch.password) },
    },
    req
  )
  return ok({ id: updated.id })
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const current = await requirePermission("delete_admins")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Admin")

  if (current.id === id) throw forbidden("You cannot delete yourself.")

  const admin = await prisma.adminUser.findUnique({
    where: { id },
    include: { adminRoles: { include: { role: { select: { key: true } } } } },
  })
  if (!admin) throw notFound("Admin not found.")

  const targetIsSuper = admin.adminRoles.some((ar) => SUPER_ADMIN_KEYS.includes(ar.role.key))
  if (targetIsSuper) {
    if (!(await isSuperAdmin(current.id))) throw forbidden("Only a Super Admin can delete a Super Admin.")
    const superAdminCount = await prisma.adminUser.count({
      where: { adminRoles: { some: { role: { key: { in: SUPER_ADMIN_KEYS } } } } },
    })
    if (superAdminCount <= 1) throw forbidden("Cannot delete the last Super Admin.")
  }

  await prisma.adminUser.delete({ where: { id } })
  await logAdmin(current, "admin.deleted", { meta: { id, email: admin.email } }, req)
  return noContent()
})
