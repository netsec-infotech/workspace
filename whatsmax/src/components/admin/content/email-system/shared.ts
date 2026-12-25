/**
 * Types and pure helpers shared by the Email System page, its client components
 * and the `/api/admin/email-system/**` routes. No "use client" and no server
 * imports, so both sides can use it.
 */

export const ENCRYPTION_OPTIONS = [
  { value: "tls", label: "TLS" },
  { value: "ssl", label: "SSL" },
  { value: "none", label: "None" },
] as const

export type SmtpEncryption = (typeof ENCRYPTION_OPTIONS)[number]["value"]

/** One SMTP configuration as the API returns it — never carries the password. */
export interface SmtpConfig {
  id: number
  host: string
  port: number
  username: string
  encryption: string
  from_email: string
  from_name: string
  is_active: boolean
  has_password: boolean
  /** `host:port`, mirrors SmtpConfiguration::getSummaryAttribute. */
  summary: string
}

export interface TemplateRow {
  id: number
  name: string
  slug: string
  subject: string | null
  content: string | null
  enabled: boolean
  /** From `meta.description` (EmailSystemController@index). */
  description: string | null
  /** From `meta.placeholders` — bare token names, without the braces. */
  placeholders: string[]
  updated_at: string
}

interface SmtpRowLike {
  id: number
  host: string
  port: number
  username: string
  password?: string | null
  encryption: string
  from_email: string
  from_name: string
  is_active: boolean
}

/** Public shape of a configuration. The stored password never leaves the server. */
export function serializeSmtp(row: SmtpRowLike): SmtpConfig {
  return {
    id: row.id,
    host: row.host,
    port: row.port,
    username: row.username,
    encryption: row.encryption,
    from_email: row.from_email,
    from_name: row.from_name,
    is_active: row.is_active,
    has_password: Boolean(row.password),
    summary: `${row.host}:${row.port}`,
  }
}

/** Same order as EmailSystemController@index: active first, then oldest first. */
export function sortSmtpConfigs<T extends { id: number; is_active: boolean }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.id - b.id)
}

/**
 * A blank password — or one made only of mask characters echoed back by a form
 * — means "keep the stored one" (EmailSystemController@updateSmtp).
 */
export function keepsStoredPassword(password: string | null | undefined): boolean {
  if (password === null || password === undefined) return true
  if (password === "") return true
  return /^[•*●]+$/.test(password)
}

/** Pull `description` / `placeholders` out of a template's free-form `meta` JSON. */
export function templateMeta(meta: unknown): { description: string | null; placeholders: string[] } {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return { description: null, placeholders: [] }
  }
  const m = meta as Record<string, unknown>
  const description =
    typeof m.description === "string" && m.description.trim() !== "" ? m.description : null
  const placeholders = Array.isArray(m.placeholders)
    ? m.placeholders.filter((p): p is string => typeof p === "string" && p.trim() !== "")
    : []
  return { description, placeholders }
}

/** `user_name` → `{{user_name}}`. */
export function placeholderToken(name: string): string {
  return `{{${name}}}`
}
