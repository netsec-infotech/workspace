import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import {
  RolesClient,
  type RoleRow,
  type PermissionRow,
} from "@/components/admin/content/roles-client"

export const metadata = { title: "Roles & permissions" }

export default async function AdminRolesPage() {
  await requirePermissionPage(["view_admin_roles", "manage_admin_roles"])

  const [roleRows, permissionRows] = await Promise.all([
    prisma.role.findMany({
      orderBy: { name: "asc" },
      include: {
        rolePermissions: { select: { permission_id: true } },
        _count: { select: { adminRoles: true, rolePermissions: true } },
      },
    }),
    prisma.permission.findMany({ orderBy: [{ category: "asc" }, { key: "asc" }] }),
  ])

  const roles: RoleRow[] = roleRows.map((r) => ({
    id: r.id,
    name: r.name,
    key: r.key,
    description: r.description,
    is_system: r.is_system,
    permissions_count: r._count.rolePermissions,
    admins_count: r._count.adminRoles,
    permission_ids: r.rolePermissions.map((rp) => rp.permission_id),
  }))

  const permissions: PermissionRow[] = permissionRows.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
    category: p.category,
    description: p.description,
  }))

  return <RolesClient roles={roles} permissions={permissions} />
}
