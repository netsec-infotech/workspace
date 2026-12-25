import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .regex(/^[A-Za-z]{3,10}$/, "Use an ISO currency code like USD."),
  symbol: z.string().trim().min(1).max(10),
  decimals: z.coerce.number().int().min(0).max(6).default(2),
  exchange_rate: z.coerce.number().min(0).default(1),
  is_default: z.boolean().default(false),
  enabled: z.boolean().default(true),
})

/** Serialize a currency row (Decimal → number) for the client. */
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

/** GET /api/admin/currencies — list all currencies. */
export const GET = handler(async () => {
  await requirePermission("view_currencies")
  const currencies = await prisma.currency.findMany({ orderBy: { code: "asc" } })
  return ok({ currencies: currencies.map(serialize) })
})

/** POST /api/admin/currencies — create a currency. */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_currencies")
  guardDemo()
  const body = await parseBody(req, createSchema)
  const code = body.code.toUpperCase()

  const exists = await prisma.currency.findUnique({ where: { code } })
  if (exists) return fail("A currency with that code already exists.", 422)

  if (body.is_default) {
    await prisma.currency.updateMany({ where: { is_default: true }, data: { is_default: false } })
  }

  const currency = await prisma.currency.create({
    data: {
      code,
      symbol: body.symbol,
      decimals: body.decimals,
      exchange_rate: body.exchange_rate,
      is_default: body.is_default,
      enabled: body.enabled,
    },
  })
  await logAdmin(admin, "currency.created", { type: "Currency", meta: { code: currency.code } }, req)
  return created({ currency: serialize(currency) })
})
