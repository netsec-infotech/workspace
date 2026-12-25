import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { taxRateSchema } from "../schema"

type Ctx = { params: Promise<{ id: string }> }

export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("create_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Tax rate")
  const existing = await prisma.taxRate.findUnique({ where: { id } })
  if (!existing) throw notFound("Tax rate not found.")

  const body = await parseBody(req, taxRateSchema)
  const taxRate = await prisma.taxRate.update({
    where: { id },
    data: {
      name: body.name,
      country: body.country.toUpperCase(),
      region: body.region || null,
      percentage: body.percentage,
      inclusive: body.inclusive,
      enabled: body.enabled,
    },
  })
  await logAdmin(admin, "tax_rate.updated", { type: "TaxRate", id, meta: { name: taxRate.name } }, req)
  return ok({ ...taxRate, percentage: Number(taxRate.percentage) })
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("delete_plans")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Tax rate")
  const existing = await prisma.taxRate.findUnique({ where: { id } })
  if (!existing) throw notFound("Tax rate not found.")

  await prisma.taxRate.delete({ where: { id } })
  await logAdmin(admin, "tax_rate.deleted", { meta: { id, name: existing.name } }, req)
  return noContent()
})
