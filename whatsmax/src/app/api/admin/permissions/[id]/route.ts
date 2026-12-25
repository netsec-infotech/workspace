import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { permissionSchema } from "../route"

/** Port of Admin\PermissionController@update / @destroy. */

type Ctx = { params: Promise<{ id: string }> }

async function load(ctx: Ctx) {
  const id = numericParam((await ctx.params).id, "Permission")
  const permission = await prisma.permission.findUnique({ where: { id } })
  if (!permission) throw notFound("Permission not found.")
  return permission
}

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const permission = await load(ctx)
  const data = await parseBody(req, permissionSchema)

  if (data.key !== permission.key) {
    const clash = await prisma.permission.findUnique({ where: { key: data.key } })
    if (clash) return fail("A permission with that key already exists.", 422)
  }

  const updated = await prisma.permission.update({
    where: { id: permission.id },
    data: {
      key: data.key,
      name: data.name,
      category: data.category,
      description: data.description ?? null,
    },
  })
  await logAdmin(admin, "permission.updated", { type: "Permission", id: updated.id, meta: { key: updated.key } }, req)
  return ok(updated)
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_admin_roles")
  guardDemo()
  const permission = await load(ctx)

  // RolePermission rows cascade on the FK, so a permission in use can still be
  // deleted — the roles simply lose it, matching the Laravel behaviour.
  await prisma.permission.delete({ where: { id: permission.id } })
  await logAdmin(admin, "permission.deleted", { meta: { id: permission.id, key: permission.key } }, req)
  return noContent()
})
