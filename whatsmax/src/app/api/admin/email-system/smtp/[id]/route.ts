import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { resetActiveSmtpCache } from "@/lib/mailer"
import { serializeSmtp } from "@/components/admin/content/email-system/shared"
import { smtpUpdateSchema, smtpColumns, passwordPatch, requestedActive } from "../schema"

type Ctx = { params: Promise<{ id: string }> }

/** PUT — mirrors EmailSystemController@updateSmtp. */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "SMTP configuration")
  const existing = await prisma.smtpConfiguration.findUnique({ where: { id } })
  if (!existing) throw notFound("SMTP configuration not found.")

  const data = await parseBody(req, smtpUpdateSchema)
  const active = requestedActive(data)

  const row = await prisma.$transaction(async (tx) => {
    // Only one active configuration at a time.
    if (active === true) {
      await tx.smtpConfiguration.updateMany({
        where: { id: { not: id }, is_active: true },
        data: { is_active: false },
      })
    }
    return tx.smtpConfiguration.update({
      where: { id },
      data: {
        ...smtpColumns(data),
        // Blank / masked password keeps the stored one.
        ...passwordPatch(data.password),
        is_active: active ?? existing.is_active,
      },
    })
  })

  resetActiveSmtpCache()

  return ok(serializeSmtp(row))
})

/**
 * DELETE — mirrors EmailSystemController@destroySmtp, which has no guard: the
 * active configuration can be removed too, after which mail falls back to the
 * environment transport until another one is activated.
 */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "SMTP configuration")
  const existing = await prisma.smtpConfiguration.findUnique({ where: { id } })
  if (!existing) throw notFound("SMTP configuration not found.")

  await prisma.smtpConfiguration.delete({ where: { id } })
  resetActiveSmtpCache()

  return noContent()
})
