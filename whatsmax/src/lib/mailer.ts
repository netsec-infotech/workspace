import nodemailer, { type Transporter } from "nodemailer"
import { env } from "@/lib/env"
import { getBranding, mailFromName } from "@/lib/branding"

/**
 * Mail transport. `log` transport (default in dev) renders messages to the
 * console instead of sending — mirrors Laravel's MAIL_MAILER=log.
 */

let transporter: Transporter | null = null

function getTransport(): Transporter {
  if (transporter) return transporter

  if (env.mail.transport === "smtp" && env.mail.host) {
    transporter = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.port === 465,
      auth: env.mail.username
        ? { user: env.mail.username, pass: env.mail.password }
        : undefined,
    })
  } else {
    // jsonTransport: serializes the message; we log it.
    transporter = nodemailer.createTransport({ jsonTransport: true })
  }
  return transporter
}

export interface MailMessage {
  to: string | string[]
  subject: string
  html?: string
  text?: string
  from?: string
}

/**
 * Per-message SMTP transport override (e.g. a workspace's own SMTP server from
 * workspace_smtp_configs). Credentials must already be decrypted by the caller.
 */
export interface SmtpOverride {
  host: string
  port: number
  username?: string | null
  password?: string | null
  encryption?: string | null
  from_email?: string | null
  from_name?: string | null
}

/**
 * The active global SMTP row, decrypted — the Next.js equivalent of
 * `SmtpConfiguration::getActive()`, which every Laravel transactional mail goes
 * through. Cached briefly so a burst of sends is not a burst of queries.
 *
 * Imported lazily: src/lib/db and src/lib/crypto pull in Prisma, and this module
 * is also loaded by scripts that have no database.
 */
let activeSmtpCache: { value: SmtpOverride | null; at: number } | null = null
const ACTIVE_SMTP_TTL_MS = 30_000

async function activeGlobalSmtp(): Promise<SmtpOverride | null> {
  if (activeSmtpCache && Date.now() - activeSmtpCache.at < ACTIVE_SMTP_TTL_MS) {
    return activeSmtpCache.value
  }

  let value: SmtpOverride | null = null
  try {
    const { prisma } = await import("@/lib/db")
    const { decrypt } = await import("@/lib/crypto")
    const row = await prisma.smtpConfiguration.findFirst({
      where: { is_active: true },
      // Same pick as SmtpConfiguration::getActive() (`first()` = lowest id),
      // should more than one row ever be flagged active.
      orderBy: { id: "asc" },
    })
    if (row?.host) {
      value = {
        host: row.host,
        port: row.port,
        username: row.username,
        password: row.password ? decrypt(row.password) : null,
        encryption: row.encryption,
        from_email: row.from_email,
        from_name: row.from_name,
      }
    }
  } catch {
    // No database (build, scripts) or no row — fall back to env.
    value = null
  }

  activeSmtpCache = { value, at: Date.now() }
  return value
}

/** Drop the cached SMTP row so an admin's save takes effect immediately. */
export function resetActiveSmtpCache(): void {
  activeSmtpCache = null
}

export async function sendMail(msg: MailMessage, smtp?: SmtpOverride): Promise<void> {
  // No explicit override → use the admin-configured global SMTP row when there
  // is one, so the Email System screen actually governs outbound mail.
  const effective = smtp ?? (await activeGlobalSmtp())
  if (effective) {
    smtp = effective
  }
  // MAIL_FROM_NAME tracks the brand unless it was set to something else, the
  // way BrandingServiceProvider re-points `mail.from.name` at the admin's name.
  const fromName = mailFromName(await getBranding())

  if (smtp) {
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.encryption === "ssl" || smtp.port === 465,
      auth: smtp.username
        ? { user: smtp.username, pass: smtp.password ?? "" }
        : undefined,
    })
    const from =
      msg.from ||
      (smtp.from_email
        ? `"${smtp.from_name || fromName}" <${smtp.from_email}>`
        : `"${fromName}" <${env.mail.fromAddress}>`)
    try {
      await transport.sendMail({ from, ...msg })
    } finally {
      transport.close()
    }
    return
  }

  const from = msg.from || `"${fromName}" <${env.mail.fromAddress}>`
  const info = await getTransport().sendMail({ from, ...msg })
  if (env.mail.transport !== "smtp") {
    console.info("[mail:log]", JSON.stringify({ to: msg.to, subject: msg.subject }))
  }
  return void info
}
