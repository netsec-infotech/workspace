import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, forbidden } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { isValidTimezone } from "@/lib/format-tz"
import {
  DIGEST_KEY,
  canManageOrganisation,
  loadSettings,
} from "@/modules/shared/services/client-settings"

/**
 * Client settings — port of Client/SettingsController (index/update):
 *  - personal preferences (locale, display currency, timezone) for any member;
 *  - the workspace row (name, default locale, currency — the port is
 *    workspace-centric) and the organisation fields (client name/email/phone/
 *    address) for administrators only (SettingsController.php:101);
 *  - the `weekly_digest_enabled` ClientSetting (read by the weekly digest task).
 */

export const GET = handler(async () => {
  const user = await requireUser()
  const workspaceId = await requireWorkspaceId()
  return ok(await loadSettings(user, workspaceId))
})

const updateSchema = z.object({
  // Personal preferences (SettingsController@update: locale/display_currency/timezone)
  locale: z.string().max(16).nullable().optional(),
  display_currency: z.string().max(10).nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  // Workspace row (port-specific; administrators only)
  name: z.string().trim().min(1).max(255).optional(),
  default_locale: z.string().max(10).optional(),
  currency_code: z.string().max(10).nullable().optional(),
  // Organisation (administrators only)
  client_name: z.string().trim().max(255).nullable().optional(),
  client_email: z.string().trim().email().max(255).nullable().or(z.literal("")).optional(),
  client_phone: z.string().trim().max(64).nullable().optional(),
  client_address: z.string().trim().nullable().optional(),
  // Digest
  weekly_digest_enabled: z.boolean().nullable().optional(),
})

export const PUT = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, updateSchema)

  const [localeCodes, currencyCodes] = await Promise.all([
    prisma.locale
      .findMany({ where: { enabled: true }, select: { code: true } })
      .then((rows) => rows.map((r) => r.code)),
    prisma.currency
      .findMany({ where: { enabled: true }, select: { code: true } })
      .then((rows) => rows.map((r) => r.code)),
  ])
  const allowedLocales = localeCodes.length ? localeCodes : ["en"]
  const allowedCurrencies = currencyCodes.length ? currencyCodes : ["USD"]

  // Rule::in(...) / timezone:all — reject rather than silently coerce.
  const errors: Record<string, string[]> = {}
  if (body.locale && !allowedLocales.includes(body.locale)) {
    errors.locale = ["The selected language is not enabled."]
  }
  if (body.display_currency && !allowedCurrencies.includes(body.display_currency)) {
    errors.display_currency = ["The selected currency is not enabled."]
  }
  if (body.timezone && !isValidTimezone(body.timezone)) {
    errors.timezone = ["The timezone must be a valid IANA timezone."]
  }
  if (body.default_locale !== undefined && !allowedLocales.includes(body.default_locale)) {
    errors.default_locale = ["The selected language is not enabled."]
  }
  if (body.currency_code && !allowedCurrencies.includes(body.currency_code)) {
    errors.currency_code = ["The selected currency is not enabled."]
  }
  if (Object.keys(errors).length) {
    return fail("The given data was invalid.", 422, { errors })
  }

  const touchesOrganisation =
    body.name !== undefined ||
    body.default_locale !== undefined ||
    body.currency_code !== undefined ||
    body.client_name !== undefined ||
    body.client_email !== undefined ||
    body.client_phone !== undefined ||
    body.client_address !== undefined

  const isAdmin = await canManageOrganisation(user, workspaceId)
  if (touchesOrganisation && !isAdmin) {
    throw forbidden("Only an administrator can change organisation settings.")
  }

  // Personal preferences — null keeps the current value (Laravel skips nulls).
  const prefs: Record<string, string> = {}
  if (body.locale) prefs.locale = body.locale
  if (body.display_currency) prefs.display_currency = body.display_currency
  if (body.timezone) prefs.timezone = body.timezone
  if (Object.keys(prefs).length) {
    await prisma.user.update({ where: { id: user.id }, data: prefs })
  }

  if (isAdmin) {
    const ws: Record<string, string | null> = {}
    if (body.name !== undefined) ws.name = body.name
    if (body.default_locale !== undefined) ws.default_locale = body.default_locale
    if (body.currency_code !== undefined) ws.currency_code = body.currency_code || null
    if (Object.keys(ws).length) {
      await prisma.workspace.update({ where: { id: workspaceId }, data: ws })
    }

    if (user.client_id) {
      const client: Record<string, string | null> = {}
      if (body.client_name !== undefined && body.client_name) client.name = body.client_name
      if (body.client_email !== undefined) client.email = body.client_email || null
      if (body.client_phone !== undefined) client.phone = body.client_phone || null
      if (body.client_address !== undefined) client.address = body.client_address || null
      if (Object.keys(client).length) {
        await prisma.client.update({ where: { id: user.client_id }, data: client })
      }
    }
  }

  // Digest preference (ClientSetting::set)
  if (user.client_id && body.weekly_digest_enabled !== undefined && body.weekly_digest_enabled !== null) {
    await prisma.clientSetting.upsert({
      where: { client_id_key: { client_id: user.client_id, key: DIGEST_KEY } },
      create: { client_id: user.client_id, key: DIGEST_KEY, value: body.weekly_digest_enabled ? "1" : "0" },
      update: { value: body.weekly_digest_enabled ? "1" : "0" },
    })
  }

  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
  return ok({ message: "Settings saved.", ...(await loadSettings(fresh, workspaceId)) })
})
