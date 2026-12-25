import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import {
  buildTranslations,
  groups,
} from "@/app/api/admin/translations/_service"

/**
 * GET /api/admin/locales/[code]/strings — the flat-dictionary translation editor
 * payload for one locale (filtered rows + group list). Port of the translation
 * table LocaleController::index builds for Admin/Locales/Index.
 *
 * Query: group, search, missing (missing = empty or still equal to English).
 */
type Ctx = { params: Promise<{ code: string }> }

const querySchema = z.object({
  group: z.string().optional(),
  search: z.string().optional(),
  missing: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false")])
    .optional(),
})

export const GET = handler(async (req, ctx: Ctx) => {
  await requirePermission("view_languages")

  const { code } = await ctx.params
  const q = parseQuery(req, querySchema)
  const missingOnly = q.missing === "1" || q.missing === "true"

  const [translations, groupList] = await Promise.all([
    buildTranslations(code.toLowerCase(), {
      group: q.group,
      search: q.search,
      missingOnly,
    }),
    groups(),
  ])

  return ok({
    locale: code.toLowerCase(),
    translations,
    groups: groupList,
    filters: { group: q.group ?? "", search: q.search ?? "", missing: missingOnly },
  })
})
