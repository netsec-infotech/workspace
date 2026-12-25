import { z } from "zod"
import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"

type Ctx = { params: Promise<{ id: string; userId: string }> }

const schema = z
  .object({
    name: z.string().min(1).max(255),
    email: z.string().email().max(255),
    password: z.string().min(8).max(255).optional().or(z.literal("")),
    password_confirmation: z.string().optional(),
    client_role: z.enum(["administrator", "staff"]),
    status: z.enum(["active", "inactive"]),
  })
  .refine((d) => !d.password || !d.password_confirmation || d.password === d.password_confirmation, {
    message: "Passwords do not match.",
    path: ["password_confirmation"],
  })

async function findUser(clientId: number, userId: number) {
  const user = await prisma.user.findFirst({ where: { id: userId, client_id: clientId } })
  if (!user) throw notFound("User not found.")
  return user
}

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_clients")
  guardDemo()
  const { id, userId } = await ctx.params
  const clientId = numericParam(id, "Client")
  await findUser(clientId, numericParam(userId, "User"))

  const data = await parseBody(req, schema)
  try {
    const user = await prisma.user.update({
      where: { id: numericParam(userId, "User") },
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        client_role: data.client_role,
        status: data.status,
        ...(data.password ? { password: await bcrypt.hash(data.password, 10) } : {}),
      },
      select: { id: true, name: true, email: true, client_role: true, status: true, created_at: true },
    })
    await logAdmin(admin, "client.user_updated", { type: "User", id: user.id, meta: { client_id: clientId } }, req)
    return ok({ user: { ...user, created_at: user.created_at.toISOString() } })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("This email is already registered.", 422, {
        errors: { email: ["This email is already registered."] },
      })
    }
    throw e
  }
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_clients")
  guardDemo()
  const { id, userId } = await ctx.params
  const clientId = numericParam(id, "Client")
  const user = await findUser(clientId, numericParam(userId, "User"))

  // Cannot delete the last client administrator (ClientController@destroyUser
  // counts every administrator, active or not).
  if (user.client_role === "administrator") {
    const admins = await prisma.user.count({
      where: { client_id: clientId, client_role: "administrator" },
    })
    if (admins <= 1) {
      return fail("Cannot delete the last client administrator.", 422)
    }
  }
  await prisma.user.delete({ where: { id: numericParam(userId, "User") } })
  await logAdmin(admin, "client.user_deleted", { type: "User", meta: { client_id: clientId, email: user.email } }, req)
  return noContent()
})
