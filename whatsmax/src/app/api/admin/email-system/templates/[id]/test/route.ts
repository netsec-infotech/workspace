import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { sendMail } from "@/lib/mailer"

/**
 * POST /api/admin/email-system/templates/[id]/test — send one template to an
 * address so the admin can see how it renders. Port of
 * EmailSystemController@testTemplate.
 *
 * Placeholders are left untouched: the point is to preview the template itself,
 * not a filled-in copy of it.
 */

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({ email: z.string().email() })

export const POST = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Template")
  const { email } = await parseBody(req, schema)

  const template = await prisma.template.findUnique({ where: { id } })
  if (!template) throw notFound("Template not found.")

  const active = await prisma.smtpConfiguration.findFirst({ where: { is_active: true } })
  if (!active) {
    return fail("No active SMTP configuration. Please activate one first.", 422)
  }

  try {
    await sendMail({
      to: email,
      subject: `[Test] ${template.subject || template.name}`,
      html: template.content || "<p>No content.</p>",
    })
  } catch (e) {
    return fail((e as Error).message, 500)
  }

  return ok({ message: "Test email sent successfully." })
})
