import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { decrypt } from "@/lib/crypto"
import { env } from "@/lib/env"
import { sendMail } from "@/lib/mailer"
import { smtpTestSchema } from "@/modules/broadcasting/schemas"

function safeDecrypt(stored: string): string {
  if (!stored) return ""
  try {
    return decrypt(stored)
  } catch {
    return stored // legacy plaintext row
  }
}

/**
 * POST /api/app/email-server/test — EmailServerController::testEmail. Sends a
 * test message through the workspace's own ACTIVE SMTP config (never the
 * platform fallback, so a pass really proves these credentials work).
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { email } = await parseBody(req, smtpTestSchema)

  const smtp = await prisma.workspaceSmtpConfig.findFirst({
    where: { workspace_id: workspaceId, is_active: true },
  })
  if (!smtp) {
    return fail("No workspace SMTP configured. Please add your SMTP configuration first.", 422)
  }

  try {
    await sendMail(
      {
        to: email,
        subject: `Test email from ${env.appName}`,
        html: "<p>This is a test email. Your SMTP configuration is working correctly.</p>",
      },
      {
        host: smtp.host,
        port: smtp.port,
        username: smtp.username,
        password: safeDecrypt(smtp.password),
        encryption: smtp.encryption,
        from_email: smtp.from_email,
        from_name: smtp.from_name,
      }
    )
    return ok({ message: "Test email sent successfully." })
  } catch (e) {
    return fail((e as Error).message || "Could not send the test email.", 500)
  }
})
