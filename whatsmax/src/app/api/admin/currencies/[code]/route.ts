import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ code: string }> }

const updateSchema = z.object({
  symbol: z.string().trim().min(1).max(10).optional(),
  decimals: z.coerce.number().int().min(0).max(6).optional(),
  exchange_rate: z.coerce.number().min(0).optional(),
  is_default: z.boolean().optional(),
  enabled: z.boolean().optional(),
})

function serialize(c: {
  code: string
  symbol: string
  decimals: number
  exchange_rate: { toString(): string }
  is_default: boolean
  enabled: boolean
}) {
  return {
    code: c.code,
    symbol: c.symbol,
    decimals: c.decimals,
    exchange_rate: Number(c.exchange_rate.toString()),
    is_default: c.is_default,
    enabled: c.enabled,
  }
}

async function load(code: string) {
  const currency = await prisma.currency.findUnique({ where: { code: code.toUpperCase() } })
  if (!currency) throw notFound("Currency not found.")
  return currency
}

/** PUT /api/admin/currencies/[code] — update a currency (only one can be default). */
export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_currencies")
  guardDemo()
  const { code } = await ctx.params
  const currency = await load(code)
  const body = await parseBody(req, updateSchema)

  if (body.is_default) {
    await prisma.currency.updateMany({
      where: { is_default: true, code: { not: currency.code } },
      data: { is_default: false },
    })
  }

  const updated = await prisma.currency.update({
    where: { code: currency.code },
    data: {
      symbol: body.symbol ?? currency.symbol,
      decimals: body.decimals ?? currency.decimals,
      exchange_rate: body.exchange_rate ?? currency.exchange_rate,
      is_default: body.is_default ?? currency.is_default,
      enabled: body.enabled ?? currency.enabled,
    },
  })
  await logAdmin(admin, "currency.updated", { type: "Currency", meta: { code: updated.code, is_default: updated.is_default } }, req)
  return ok({ currency: serialize(updated) })
})

/** DELETE /api/admin/currencies/[code] — the default currency cannot be deleted. */
export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_currencies")
  guardDemo()
  const { code } = await ctx.params
  const currency = await load(code)
  if (currency.is_default)
    return fail("Cannot delete the default currency. Set another as default first.", 422)

  await prisma.currency.delete({ where: { code: currency.code } })
  await logAdmin(admin, "currency.deleted", { meta: { code: currency.code } }, req)
  return noContent()
})
