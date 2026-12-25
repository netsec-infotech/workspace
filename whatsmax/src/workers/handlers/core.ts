import { QUEUES } from "@/lib/queue"
import { sendMail, type MailMessage, type SmtpOverride } from "@/lib/mailer"
import { deliverWebhook } from "@/lib/webhook-delivery"
import { runWorkspaceExport } from "@/modules/shared/services/workspace-export"
import { registerHandler } from "../registry"

/**
 * Core infrastructure handlers:
 *  - webhooks/deliver     → outbound webhook delivery with retry backoff
 *  - mail/send            → { opts: MailMessage, smtp?: SmtpOverride }
 *  - mail/workspace-export→ GDPR workspace export; rides the mail queue since
 *                           its end result is the "export ready" email (there
 *                           is no generic/default queue in QUEUES).
 */
export function register(): void {
  registerHandler(QUEUES.webhooks, "deliver", async (data) => {
    await deliverWebhook(
      Number(data.endpointId),
      String(data.event),
      (data.payload ?? {}) as Record<string, unknown>,
      Number(data.attempt ?? 1)
    )
  })

  registerHandler(QUEUES.mail, "send", async (data) => {
    await sendMail(
      (data.opts ?? data.message) as MailMessage,
      data.smtp as SmtpOverride | undefined
    )
  })

  registerHandler(QUEUES.mail, "workspace-export", async (data) => {
    await runWorkspaceExport(Number(data.workspaceId), Number(data.userId))
  })
}
