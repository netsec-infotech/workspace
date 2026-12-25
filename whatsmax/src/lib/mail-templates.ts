import { prisma } from "@/lib/db"
import { sendMail } from "@/lib/mailer"
import { getAppName } from "@/lib/branding"

/**
 * Admin-editable transactional email templates — the port of
 * App\Services\Mail\MailService::sendWithTemplate.
 *
 * Templates live in the `templates` table (type "email", keyed by slug) and are
 * edited from Admin → Email System. Placeholders are `{{snake_case}}` tokens
 * substituted verbatim, matching MailService::replacePlaceholders.
 *
 * A caller that has a sensible built-in body passes `fallback`: a missing or
 * disabled row then still sends, rather than silently dropping a password reset
 * because someone unticked a checkbox.
 */

export type Replacements = Record<string, string | number | null | undefined>

/** `{{key}}` → value. Unknown tokens are left alone, exactly like the Laravel version. */
export function replacePlaceholders(text: string, replacements: Replacements): string {
  let out = text
  for (const [key, value] of Object.entries(replacements)) {
    out = out.split(`{{${key}}}`).join(String(value ?? ""))
  }
  return out
}

export interface RenderedTemplate {
  subject: string
  html: string
}

/** Render an email template by slug, or null when it is missing/disabled. */
export async function renderEmailTemplate(
  slug: string,
  replacements: Replacements = {}
): Promise<RenderedTemplate | null> {
  const template = await prisma.template.findFirst({
    where: { slug, type: "email", enabled: true },
  })
  if (!template) return null

  return {
    subject: replacePlaceholders(template.subject || template.name, replacements),
    html: replacePlaceholders(template.content ?? "", replacements),
  }
}

/**
 * Send a templated transactional email. Returns true when a message was handed
 * to the mailer.
 *
 * Transactional mail must never surface an SMTP error to the end user, so send
 * failures are logged and reported as `false` (MailService parity).
 */
export async function sendTemplatedMail(
  slug: string,
  to: string,
  replacements: Replacements = {},
  fallback?: RenderedTemplate
): Promise<boolean> {
  // The admin-configured brand, as BrandingServiceProvider makes config('app.name').
  const withDefaults: Replacements = { app_name: await getAppName(), ...replacements }

  const rendered = (await renderEmailTemplate(slug, withDefaults)) ?? fallback
  if (!rendered) {
    console.warn(`[mail] email template not found or disabled: ${slug}`)
    return false
  }

  try {
    await sendMail({ to, subject: rendered.subject, html: rendered.html })
    return true
  } catch (e) {
    console.error(`[mail] template "${slug}" send failed:`, (e as Error).message)
    return false
  }
}
