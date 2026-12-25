import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../_lib/resources"
import { meUpdateSchema } from "../_lib/schemas"
import { v1Handler, parseInput } from "../_lib/http"

export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  return ok({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    email_verified_at: iso(user.email_verified_at),
    created_at: iso(user.created_at),
  })
})

export const PATCH = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  guardDemo()
  const data = await parseInput(req, meUpdateSchema)
  if (data.name !== undefined) {
    await prisma.user.update({ where: { id: user.id }, data: { name: data.name } })
  }
  return ok({ ok: true })
})
