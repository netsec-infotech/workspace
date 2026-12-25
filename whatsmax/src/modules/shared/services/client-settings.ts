import { prisma } from "@/lib/db"
import { isManager } from "@/app/api/app/team/_shared"

/** Client/SettingsController@index props + the `isClientAdministrator()` gate. */

export const DIGEST_KEY = "weekly_digest_enabled"

export async function canManageOrganisation(user: { id: number; client_role: string | null }, workspaceId: number) {
  return user.client_role === "administrator" || (await isManager(user.id, workspaceId))
}

export async function loadSettings(user: {
  id: number
  client_id: number | null
  client_role: string | null
  locale: string | null
  display_currency: string | null
  timezone: string | null
}, workspaceId: number) {
  const isAdmin = await canManageOrganisation(user, workspaceId)
  const [workspace, locales, currencies, client, digest] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, default_locale: true, currency_code: true },
    }),
    prisma.locale.findMany({
      where: { enabled: true },
      orderBy: [{ is_default: "desc" }, { sort_order: "asc" }],
      select: { code: true, name: true },
    }),
    prisma.currency.findMany({
      where: { enabled: true },
      orderBy: { code: "asc" },
      select: { code: true, symbol: true },
    }),
    user.client_id && isAdmin
      ? prisma.client.findUnique({
          where: { id: user.client_id },
          select: { id: true, name: true, email: true, phone: true, address: true },
        })
      : Promise.resolve(null),
    user.client_id
      ? prisma.clientSetting.findUnique({
          where: { client_id_key: { client_id: user.client_id, key: DIGEST_KEY } },
        })
      : Promise.resolve(null),
  ])

  return {
    workspace,
    preferences: {
      locale: user.locale ?? null,
      display_currency: user.display_currency ?? "USD",
      timezone: user.timezone ?? "UTC",
    },
    client,
    can_manage: isAdmin,
    digest_enabled: !(digest?.value === "0" || digest?.value === "false"),
    locales: locales.length ? locales : [{ code: "en", name: "English" }],
    currencies: currencies.length ? currencies : [{ code: "USD", symbol: "$" }],
  }
}

