import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { resetActiveSmtpCache } from "@/lib/mailer"
import { serializeSmtp } from "@/components/admin/content/email-system/shared"

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/admin/email-system/smtp/[id]/activate — make this the one active
 * configuration. Mirrors EmailSystemController@activateSmtp.
 */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "SMTP configuration")
  const existing = await prisma.smtpConfiguration.findUnique({ where: { id } })
  if (!existing) throw notFound("SMTP configuration not found.")

  const [, row] = await prisma.$transaction([
    prisma.smtpConfiguration.updateMany({
      where: { id: { not: id }, is_active: true },
      data: { is_active: false },
    }),
    prisma.smtpConfiguration.update({ where: { id }, data: { is_active: true } }),
  ])

  resetActiveSmtpCache()

  return ok(serializeSmtp(row))
})
