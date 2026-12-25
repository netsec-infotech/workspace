import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { invalidateI18nCache } from "@/i18n/cache"
import { clearOverrides } from "@/i18n/store"

type Ctx = { params: Promise<{ code: string }> }

const updateSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  native_name: z.string().trim().max(255).optional(),
  flag: z.string().trim().max(20).optional(),
  enabled: z.boolean().optional(),
  is_rtl: z.boolean().optional(),
  sort_order: z.coerce.number().int().min(0).optional(),
  // When true, promote this locale to default (clears the others).
  set_default: z.boolean().optional(),
})

async function load(code: string) {
  const locale = await prisma.locale.findUnique({ where: { code: code.toLowerCase() } })
  if (!locale) throw notFound("Locale not found.")
  return locale
}

/** PUT /api/admin/locales/[code] — update a locale; supports set_default action. */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_languages")
  guardDemo()
  const { code } = await ctx.params
  const locale = await load(code)
  const body = await parseBody(req, updateSchema)

  let is_default = locale.is_default
  if (body.set_default) {
    const enabled = body.enabled ?? locale.enabled
    if (!enabled) return fail("Enable the locale before making it the default.", 422)
    await prisma.locale.updateMany({
      where: { is_default: true, code: { not: locale.code } },
      data: { is_default: false },
    })
    is_default = true
  }

  const updated = await prisma.locale.update({
    where: { code: locale.code },
    data: {
      name: body.name ?? locale.name,
      native_name: body.native_name ?? locale.native_name,
      flag: body.flag === undefined ? locale.flag : body.flag || null,
      enabled: body.enabled ?? locale.enabled,
      is_rtl: body.is_rtl ?? locale.is_rtl,
      sort_order: body.sort_order ?? locale.sort_order,
      is_default,
    },
  })
  // LocaleController@update / @setDefault: enabled/default/RTL edits reach the
  // resolver and <html dir> on the next request.
  await invalidateI18nCache()
  return ok({ locale: updated })
})

/** DELETE /api/admin/locales/[code] — cannot delete the default or last enabled locale. */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_languages")
  guardDemo()
  const { code } = await ctx.params
  const locale = await load(code)

  if (locale.is_default)
    return fail("Cannot delete the default language. Set another as default first.", 422)
  const enabledCount = await prisma.locale.count({ where: { enabled: true } })
  if (enabledCount <= 1) return fail("Cannot delete the last enabled language.", 422)

  await prisma.locale.delete({ where: { code: locale.code } })
  await clearOverrides(locale.code)
  return noContent()
})
