import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encrypt } from "@/lib/crypto"
import { resetActiveSmtpCache } from "@/lib/mailer"
import { serializeSmtp } from "@/components/admin/content/email-system/shared"
import {
  smtpStoreSchema,
  smtpUpdateSchema,
  smtpColumns,
  passwordPatch,
  requestedActive,
} from "./schema"

/**
 * Global SMTP configurations. Any number may be stored; exactly one is active
 * and that is the one outbound mail goes through (`activeGlobalSmtp()` in
 * `@/lib/mailer`). Stored passwords are encrypted and never returned.
 *
 *   GET  → every configuration, active first   (EmailSystemController@index)
 *   POST → add a configuration                 (EmailSystemController@storeSmtp)
 *   PUT  → legacy single-config upsert, kept for callers of the old contract
 */

export const GET = handler(async () => {
  await requirePermission("view_email_settings")
  const rows = await prisma.smtpConfiguration.findMany({
    orderBy: [{ is_active: "desc" }, { id: "asc" }],
  })
  return ok(rows.map(serializeSmtp))
})

export const POST = handler(async (req) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const data = await parseBody(req, smtpStoreSchema)
  const activate = requestedActive(data) === true

  // Only one active configuration at a time.
  const row = await prisma.$transaction(async (tx) => {
    if (activate) {
      await tx.smtpConfiguration.updateMany({
        where: { is_active: true },
        data: { is_active: false },
      })
    }
    return tx.smtpConfiguration.create({
      data: { ...smtpColumns(data), password: encrypt(data.password), is_active: activate },
    })
  })

  // Outbound mail resolves the active row through a short-lived cache.
  resetActiveSmtpCache()

  return created(serializeSmtp(row))
})

/**
 * @deprecated Pre-multi-config contract: upserts "the" configuration (the
 * active one, else the oldest). New callers use POST and PUT /smtp/[id].
 */
export const PUT = handler(async (req) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const data = await parseBody(req, smtpUpdateSchema)
  const active = requestedActive(data)

  const row = await prisma.$transaction(async (tx) => {
    const existing = await tx.smtpConfiguration.findFirst({
      orderBy: [{ is_active: "desc" }, { id: "asc" }],
    })
    if (active === true) {
      await tx.smtpConfiguration.updateMany({
        where: existing ? { id: { not: existing.id } } : {},
        data: { is_active: false },
      })
    }
    if (existing) {
      return tx.smtpConfiguration.update({
        where: { id: existing.id },
        data: {
          ...smtpColumns(data),
          ...passwordPatch(data.password),
          is_active: active ?? existing.is_active,
        },
      })
    }
    return tx.smtpConfiguration.create({
      data: {
        ...smtpColumns(data),
        password: passwordPatch(data.password).password ?? "",
        is_active: active ?? false,
      },
    })
  })

  resetActiveSmtpCache()

  return ok(serializeSmtp(row))
})
