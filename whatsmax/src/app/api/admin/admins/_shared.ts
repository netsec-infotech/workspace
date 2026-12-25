import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { forbidden } from "@/lib/api"
import { isSuperAdmin, SUPER_ADMIN_ROLE_KEYS } from "@/lib/rbac"

/** Helpers shared by the admin-users routes (mirrors AdminUserController). */

/** AdminUserController@store: password is `min:8|confirmed`. */
export const adminCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    email: z.string().email().max(255),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().max(255),
    status: z.enum(["ACTIVE", "INACTIVE"]),
    role_ids: z.array(z.number().int()).default([]),
  })
  .refine((v) => v.password === v.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password"],
  })

export const ADMINS_PER_PAGE = 15

export function adminSearchWhere(search?: string | null): Prisma.AdminUserWhereInput {
  const q = search?.trim()
  return q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}
}

export async function validRoleIdsFor(ids: number[]): Promise<number[]> {
  if (ids.length === 0) return []
  const rows = await prisma.role.findMany({ where: { id: { in: ids } }, select: { id: true } })
  return rows.map((r) => r.id)
}

/**
 * Hardening on top of Laravel: the Super Admin role bypasses every permission
 * check, so only a Super Admin may hand it out — otherwise `create_admins` /
 * `update_admins` alone would be a path to full control.
 */
export async function assertMayGrantRoles(actorId: number, roleIds: number[]): Promise<void> {
  if (roleIds.length === 0) return
  const grantsSuper = await prisma.role.count({
    where: { id: { in: roleIds }, key: { in: [...SUPER_ADMIN_ROLE_KEYS] } },
  })
  if (grantsSuper > 0 && !(await isSuperAdmin(actorId))) {
    throw forbidden("Only a Super Admin can assign the Super Admin role.")
  }
}

/** Active Super Admins other than `exceptId` — guards against locking everyone out. */
export async function otherActiveSuperAdmins(exceptId: number): Promise<number> {
  return prisma.adminUser.count({
    where: {
      id: { not: exceptId },
      status: "ACTIVE",
      adminRoles: { some: { role: { key: { in: [...SUPER_ADMIN_ROLE_KEYS] } } } },
    },
  })
}
