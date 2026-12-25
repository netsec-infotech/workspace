import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { ADMINS_PER_PAGE, adminSearchWhere } from "@/app/api/admin/admins/_shared"
import {
  AdminsClient,
  type AdminRow,
  type RoleOption,
} from "@/components/admin/content/admins-client"

export const metadata = { title: "Admin users" }

/** Mirrors AdminUserController@index: search on name/email, 15 per page. */
export default async function AdminsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  const current = await requirePermissionPage("view_admins")
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page ?? "1") || 1)
  const where = adminSearchWhere(sp.search)

  const [total, adminRows, roleRows] = await Promise.all([
    prisma.adminUser.count({ where }),
    prisma.adminUser.findMany({
      where,
      orderBy: { created_at: "desc" },
      include: { adminRoles: { include: { role: { select: { id: true, key: true, name: true } } } } },
      skip: (page - 1) * ADMINS_PER_PAGE,
      take: ADMINS_PER_PAGE,
    }),
    prisma.role.findMany({ orderBy: { name: "asc" }, select: { id: true, key: true, name: true } }),
  ])

  const admins: AdminRow[] = adminRows.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    status: a.status,
    roles: a.adminRoles.map((ar) => ar.role),
    role_ids: a.adminRoles.map((ar) => ar.role.id),
    created_at: a.created_at.toISOString(),
  }))

  const roles: RoleOption[] = roleRows

  return (
    <AdminsClient
      admins={admins}
      roles={roles}
      currentAdminId={current.id}
      filters={{ search: sp.search }}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / ADMINS_PER_PAGE))}
      total={total}
    />
  )
}
