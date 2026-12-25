import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { taxRateSchema } from "./schema"

export const GET = handler(async () => {
  await requirePermission("view_plans")

  const taxRates = await prisma.taxRate.findMany({
    orderBy: [{ country: "asc" }, { region: "asc" }],
  })
  return ok(taxRates.map((t) => ({ ...t, percentage: Number(t.percentage) })))
})

export const POST = handler(async (req) => {
  const admin = await requirePermission("create_plans")
  guardDemo()

  const body = await parseBody(req, taxRateSchema)
  const taxRate = await prisma.taxRate.create({
    data: {
      name: body.name,
      country: body.country.toUpperCase(),
      region: body.region || null,
      percentage: body.percentage,
      inclusive: body.inclusive,
      enabled: body.enabled,
    },
  })
  await logAdmin(admin, "tax_rate.created", { type: "TaxRate", id: taxRate.id, meta: { name: taxRate.name } }, req)
  return created({ ...taxRate, percentage: Number(taxRate.percentage) })
})
