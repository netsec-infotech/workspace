/**
 * Pure (no DB, no Node APIs) contact-import helpers, shared by the server
 * import service and the browser CSV wizard / bulk-import grid.
 * Ports ContactService::IMPORT_FIELD_ALIASES, normalizeImportRow() and
 * normalizeImportPhone() (ContactService.php:66-78, 178-261) plus the
 * detectDelimiter()/parseCsv() helpers of ImportCsvModal.jsx.
 */

export const IMPORT_TARGET_FIELDS = [
  "first_name",
  "last_name",
  "name",
  "phone_e164",
  "email",
  "country",
  "language",
  "tags",
  "opt_in_whatsapp",
  "opt_in_sms",
  "opt_in_email",
] as const

export type ImportTargetField = (typeof IMPORT_TARGET_FIELDS)[number]

/** Aliases for CSV column headers, keyed by canonical contact field. */
export const IMPORT_FIELD_ALIASES: Record<ImportTargetField, string[]> = {
  first_name: ["first_name", "firstname", "first", "fname", "given_name"],
  last_name: ["last_name", "lastname", "last", "lname", "surname", "family_name"],
  name: ["name", "full_name", "contact_name", "contact"],
  phone_e164: [
    "phone_e164",
    "phone",
    "phone_number",
    "mobile",
    "mobile_number",
    "whatsapp",
    "whatsapp_number",
    "tel",
    "telephone",
    "msisdn",
    "number",
  ],
  email: ["email", "email_address", "e_mail", "mail"],
  country: ["country", "country_code"],
  language: ["language", "lang", "locale"],
  tags: ["tags", "tag", "labels", "label"],
  opt_in_whatsapp: ["opt_in_whatsapp", "whatsapp_opt_in", "opt_in_wa", "wa_opt_in"],
  opt_in_sms: ["opt_in_sms", "sms_opt_in"],
  opt_in_email: ["opt_in_email", "email_opt_in"],
}

const ALIAS_MAP: Record<string, ImportTargetField> = (() => {
  const map: Record<string, ImportTargetField> = {}
  for (const [field, aliases] of Object.entries(IMPORT_FIELD_ALIASES)) {
    for (const alias of aliases) map[alias] = field as ImportTargetField
  }
  return map
})()

/** "Opt-in WhatsApp" → "opt_in_whatsapp" (lowercase, non-alphanumerics collapsed to "_"). */
export function normalizeHeader(header: unknown): string {
  return String(header ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
}

/** Canonical field for a raw CSV header, or null when it matches no alias. */
export function detectImportField(header: unknown): ImportTargetField | null {
  return ALIAS_MAP[normalizeHeader(header)] ?? null
}

/**
 * Light phone cleanup towards E.164: strips formatting, converts a leading
 * "00" to "+", and prefixes "+" on bare digit strings. Returns null when the
 * result is not a plausible E.164 number.
 */
export function normalizeImportPhone(raw: string): string | null {
  let phone = String(raw ?? "")
    .trim()
    .replace(/[\s().\-]+/g, "")
  if (phone.startsWith("00")) phone = "+" + phone.slice(2)
  if (phone !== "" && phone[0] !== "+" && /^\d+$/.test(phone)) phone = "+" + phone
  return /^\+[1-9]\d{6,14}$/.test(phone) ? phone : null
}

// Deliberately simple and linear — close to PHP's FILTER_VALIDATE_EMAIL for
// the inputs a contact sheet contains.
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/

export function isValidImportEmail(email: string): boolean {
  return email.length <= 191 && EMAIL_RE.test(email)
}

const TRUTHY = new Set(["yes", "y", "true", "1", "on"])

/** Laravel's import/segment truthiness: yes / y / true / 1 / on (case-insensitive). */
export function isTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true
  if (typeof value !== "string") return false
  return TRUTHY.has(value.trim().toLowerCase())
}

export interface NormalizedImportRow {
  phone_e164?: string
  email?: string
  first_name?: string
  last_name?: string
  country?: string
  language?: string
  opt_in_whatsapp?: boolean
  opt_in_sms?: boolean
  opt_in_email?: boolean
  /** Per-row tag names from a "tags" column (split on , ; |). */
  tags: string[]
}

/** First `max` characters by code point (mb_substr), so an emoji is never cut in half. */
function mbSubstr(value: string, max: number): string {
  const chars = Array.from(value)
  return chars.length > max ? chars.slice(0, max).join("") : value
}

/**
 * Map raw import row keys/values onto Contact fields. Keys may be canonical
 * field names or raw CSV headers ("First Name", "Phone"). Only fields that
 * carry a usable value are present in the result — an absent name column must
 * never null an existing contact's name.
 */
export function normalizeImportRow(row: Record<string, unknown>): NormalizedImportRow {
  const mapped: Partial<Record<ImportTargetField, string>> = {}
  for (const [key, rawValue] of Object.entries(row ?? {})) {
    const field = detectImportField(key)
    if (!field || rawValue === null || rawValue === undefined || typeof rawValue === "object") {
      continue
    }
    const value = String(rawValue).trim()
    if (value !== "" && mapped[field] === undefined) mapped[field] = value
  }

  // Split a combined "Name" column when first/last are not provided separately.
  if (mapped.name !== undefined && mapped.first_name === undefined) {
    const match = mapped.name.match(/^(\S+)(?:\s+([\s\S]*))?$/u)
    mapped.first_name = match?.[1] ?? mapped.name
    if (mapped.last_name === undefined && match?.[2]) mapped.last_name = match[2]
  }

  const data: NormalizedImportRow = { tags: [] }

  if (mapped.phone_e164 !== undefined) {
    const phone = normalizeImportPhone(mapped.phone_e164)
    if (phone) data.phone_e164 = phone
  }
  if (mapped.email !== undefined) {
    const email = mapped.email.toLowerCase()
    if (isValidImportEmail(email)) data.email = email
  }
  if (mapped.first_name) data.first_name = mbSubstr(mapped.first_name, 128)
  if (mapped.last_name) data.last_name = mbSubstr(mapped.last_name, 128)
  if (mapped.country !== undefined && Array.from(mapped.country).length <= 4) {
    data.country = mapped.country.toUpperCase()
  }
  if (mapped.language !== undefined && Array.from(mapped.language).length <= 8) {
    data.language = mapped.language.toLowerCase()
  }
  for (const field of ["opt_in_whatsapp", "opt_in_sms", "opt_in_email"] as const) {
    if (mapped[field] !== undefined) data[field] = isTruthyFlag(mapped[field])
  }
  if (mapped.tags !== undefined) {
    data.tags = [
      ...new Set(
        mapped.tags
          .split(/[,;|]/)
          .map((t) => mbSubstr(t.trim(), 64))
          .filter(Boolean)
      ),
    ]
  }

  return data
}

// ── CSV text handling ────────────────────────────────────────────────────────

export const CSV_DELIMITERS = [",", ";", "\t", "|"] as const

/** Pick the delimiter that occurs most often in the first line (comma on a tie / none). */
export function detectDelimiter(text: string): string {
  const nl = text.indexOf("\n")
  const firstLine = nl === -1 ? text : text.slice(0, nl)
  let best = ","
  let bestCount = 0
  for (const d of CSV_DELIMITERS) {
    const count = firstLine.split(d).length - 1
    if (count > bestCount) {
      best = d
      bestCount = count
    }
  }
  return best
}

export function stripBom(text: string): string {
  return text.replace(/^﻿/, "")
}

/**
 * RFC-4180-ish CSV parser: quoted fields (incl. embedded newlines and
 * delimiters), escaped quotes, CR / LF / CRLF, custom delimiter. Fully blank
 * rows are dropped. Cells are returned untrimmed.
 */
export function parseCsvMatrix(text: string, delimiter = ","): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += ch
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(field)
      field = ""
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""))
}

/**
 * Parse CSV text into header-keyed rows (BOM stripped, delimiter detected,
 * ragged rows padded / truncated to the header width instead of dropped).
 * Headers are trimmed but otherwise kept verbatim.
 */
export function csvToRecords(text: string, limit = Infinity): Record<string, string>[] {
  const clean = stripBom(text)
  const matrix = parseCsvMatrix(clean, detectDelimiter(clean))
  if (matrix.length < 2) return []
  const headers = matrix[0].map((h) => h.trim())
  const out: Record<string, string>[] = []
  for (let i = 1; i < matrix.length && out.length < limit; i++) {
    const record: Record<string, string> = {}
    headers.forEach((h, idx) => {
      if (h !== "" && record[h] === undefined) record[h] = (matrix[i][idx] ?? "").trim()
    })
    out.push(record)
  }
  return out
}
