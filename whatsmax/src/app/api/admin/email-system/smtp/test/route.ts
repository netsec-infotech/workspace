import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { decrypt } from "@/lib/crypto"
import { sendMail } from "@/lib/mailer"
import { env } from "@/lib/env"

/**
 * POST /api/admin/email-system/smtp/test — send a test email. Port of
 * EmailSystemController@testEmail, which always uses the active configuration;
 * an optional `id` additionally lets the admin try a configuration before
 * activating it.
 *
 * The send goes through the stored row explicitly (not the cached default) so
 * the admin is testing exactly what they just saved.
 */

const schema = z.object({
  email: z.string().email(),
  id: z.coerce.number().int().positive().nullable().optional(),
})

export const POST = handler(async (req) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const { email, id } = await parseBody(req, schema)

  const config = id
    ? await prisma.smtpConfiguration.findUnique({ where: { id } })
    : // Same pick as SmtpConfiguration::getActive().
      await prisma.smtpConfiguration.findFirst({ where: { is_active: true }, orderBy: { id: "asc" } })
  if (!config) {
    if (id) throw notFound("SMTP configuration not found.")
    return fail("No active SMTP configuration. Please activate one first.", 422)
  }

  try {
    await sendMail(
      {
        to: email,
        subject: `Test email from ${env.appName}`,
        html: "<p>This is a test email. Your SMTP configuration is working.</p>",
      },
      {
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password ? decrypt(config.password) : null,
        encryption: config.encryption,
        from_email: config.from_email,
        from_name: config.from_name,
      }
    )
  } catch (e) {
    return fail((e as Error).message, 500)
  }

  return ok({ message: "Test email sent successfully." })
})
