import type { AdminUser } from "@prisma/client"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/db"
import { forbidden, unauthorized } from "@/lib/api"
import { ensureLicensed, getCurrentAdmin } from "@/lib/session"
import { SUPER_ADMIN_ROLE_KEYS, type PermissionKey } from "@/lib/rbac-catalogue"

/**
 * Admin RBAC. Permissions are role-based (admin_role → role_permission →
 * permission). The permission catalogue lives in `rbac-catalogue.ts` (pure
 * data, re-exported here) — it mirrors Laravel's `PermissionSeeder` key for key,
 * and `prisma/seed.ts` seeds from it.
 *
 * Route → key mapping follows the `permission:` middleware in Laravel's
 * `routes/admin.php`.
 */

export {
  PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_SUPER_ADMIN,
  SUPER_ADMIN_ROLE_KEYS,
  SYSTEM_ROLES,
  type PermissionKey,
} from "@/lib/rbac-catalogue"

export async function adminPermissionKeys(adminId: number): Promise<Set<string>> {
  const roles = await prisma.role.findMany({
    where: { adminRoles: { some: { admin_user_id: adminId } } },
    select: {
      key: true,
      rolePermissions: { select: { permission: { select: { key: true } } } },
    },
  })
  const keys = new Set<string>()
  for (const r of roles) {
    // Super-admin bypass: Laravel syncs every permission onto SUPER_ADMIN, so
    // the role effectively holds "*" — including permissions created later.
    if (SUPER_ADMIN_ROLE_KEYS.includes(r.key)) keys.add("*")
    for (const rp of r.rolePermissions) keys.add(rp.permission.key)
  }
  return keys
}

/** Pure check against an already-loaded key set (mirrors AdminUser::hasAnyPermission). */
export function hasPermission(
  keys: Set<string> | readonly string[],
  required: string | readonly string[]
): boolean {
  const mine = keys instanceof Set ? keys : new Set(keys)
  if (mine.has("*")) return true
  const wanted = typeof required === "string" ? [required] : required
  return wanted.some((k) => mine.has(k))
}

export async function adminHasPermission(
  adminId: number,
  key: string | readonly string[]
): Promise<boolean> {
  return hasPermission(await adminPermissionKeys(adminId), key)
}

export async function isSuperAdmin(adminId: number): Promise<boolean> {
  return (await adminPermissionKeys(adminId)).has("*")
}

/**
 * API guard — mirrors `RequirePermission` middleware: 401 when not an admin (or
 * the admin was deactivated mid-session), 403 when none of the keys is held.
 *
 *   const admin = await requirePermission("view_clients")
 *   const admin = await requirePermission(["view_admin_roles", "manage_admin_roles"])
 *
 * The legacy `(adminId, key)` form is still accepted.
 */
export async function requirePermission(key: PermissionKey | readonly PermissionKey[]): Promise<AdminUser>
export async function requirePermission(adminId: number, key: PermissionKey | readonly PermissionKey[]): Promise<void>
export async function requirePermission(
  a: number | PermissionKey | readonly PermissionKey[],
  b?: PermissionKey | readonly PermissionKey[]
): Promise<AdminUser | void> {
  if (typeof a === "number") {
    if (!(await adminHasPermission(a, b ?? []))) throw denied()
    return
  }
  const admin = await getCurrentAdmin()
  if (!admin) throw unauthorized()
  if (admin.status !== "ACTIVE") throw unauthorized("Account is inactive.")
  await ensureLicensed("api") // EnsureLicensed wraps the whole admin group
  if (!(await adminHasPermission(admin.id, a))) throw denied()
  return admin
}

function denied() {
  return forbidden("You do not have permission to perform this action.")
}

/**
 * Server-component guard. Not signed in → /login; signed in without the
 * permission → back to the dashboard (Laravel redirects with "Access denied.").
 */
export async function requirePermissionPage(
  key: PermissionKey | readonly PermissionKey[]
): Promise<AdminUser> {
  const admin = await getCurrentAdmin()
  if (!admin || admin.status !== "ACTIVE") redirect("/login")
  await ensureLicensed("page")
  if (!(await adminHasPermission(admin.id, key))) redirect("/admin?denied=1")
  return admin
}
