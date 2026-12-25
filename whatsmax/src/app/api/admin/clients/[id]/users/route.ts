import { z } from "zod"
import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { logAdmin } from "@/lib/admin-audit"

type Ctx = { params: Promise<{ id: string }> }

const schema = z
  .object({
    name: z.string().min(1).max(255),
    email: z.string().email().max(255),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().optional(),
    client_role: z.enum(["administrator", "staff"]),
    status: z.enum(["active", "inactive"]),
  })
  .refine((d) => !d.password_confirmation || d.password === d.password_confirmation, {
    message: "Passwords do not match.",
    path: ["password_confirmation"],
  })

export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("update_clients")
  guardDemo()
  const clientId = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id: clientId } })
  if (!client) throw notFound("Client not found.")

  const data = await parseBody(req, schema)
  try {
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        password: await bcrypt.hash(data.password, 10),
        role: "client",
        client_id: clientId,
        client_role: data.client_role,
        status: data.status,
      },
      select: { id: true, name: true, email: true, client_role: true, status: true, created_at: true },
    })
    await logAdmin(
      admin,
      "client.user_created",
      { type: "User", id: user.id, meta: { client_id: clientId, email: user.email } },
      req
    )
    return created({ user: { ...user, created_at: user.created_at.toISOString() } })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("This email is already registered.", 422, {
        errors: { email: ["This email is already registered."] },
      })
    }
    throw e
  }
})
