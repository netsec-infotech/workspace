import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { invalidateI18nCache } from "@/i18n/cache"

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .regex(/^[a-z]{2,6}(-[a-z]{2,6})?$/i, "Use a locale code like en or pt-br."),
  name: z.string().trim().min(1).max(255),
  native_name: z.string().trim().max(255).optional(),
  flag: z.string().trim().max(20).optional(),
  enabled: z.boolean().default(true),
  is_default: z.boolean().default(false),
  is_rtl: z.boolean().default(false),
  sort_order: z.coerce.number().int().min(0).default(0),
})

/** GET /api/admin/locales — list all locales (default first, then sort_order). */
export const GET = handler(async () => {
  await requirePermission("view_languages")
  const locales = await prisma.locale.findMany({
    orderBy: [{ is_default: "desc" }, { sort_order: "asc" }, { code: "asc" }],
  })
  return ok({ locales })
})

/** POST /api/admin/locales — create a locale. */
export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()
  const body = await parseBody(req, createSchema)
  const code = body.code.toLowerCase()

  const exists = await prisma.locale.findUnique({ where: { code } })
  if (exists) return fail("A locale with that code already exists.", 422)

  if (body.is_default) {
    await prisma.locale.updateMany({ where: { is_default: true }, data: { is_default: false } })
  }

  const locale = await prisma.locale.create({
    data: {
      code,
      name: body.name,
      native_name: body.native_name || body.name,
      flag: body.flag || null,
      enabled: body.enabled,
      is_default: body.is_default,
      is_rtl: body.is_rtl,
      sort_order: body.sort_order,
    },
  })
  // LocaleController@store: createLocaleFile(copyFromEn) + invalidateCache.
  // The port needs no file — a code without a shipped bundle renders English
  // until translated — so only the registry/dictionary caches are bumped.
  await invalidateI18nCache()
  return created({ locale })
})
