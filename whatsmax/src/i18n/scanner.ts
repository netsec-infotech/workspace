import { promises as fs } from "node:fs"
import path from "node:path"

/**
 * Port of app/Services/I18n/TranslationKeyScanner.php — discovers translation
 * keys used in source. Shared by `scripts/i18n-scan.ts`, the admin editor's
 * "scan keys" action and the unit gate `tests/unit/i18n-keys.test.ts`.
 * Plain node fs, no Next imports, so it runs in all three.
 */

export const SOURCE_EXTENSIONS = ["ts", "tsx", "js", "jsx"]

export async function walkSource(
  dir: string,
  exts: readonly string[],
  onFile: (file: string) => Promise<void>
): Promise<void> {
  let entries: import("node:fs").Dirent[]
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue
      await walkSource(full, exts, onFile)
    } else if (exts.includes(path.extname(entry.name).slice(1).toLowerCase())) {
      await onFile(full)
    }
  }
}

function isLocaleBundle(file: string): boolean {
  return file.includes(`${path.sep}i18n${path.sep}locales${path.sep}`)
}

/**
 * Literal keys passed to t(...) with a double- or single-quoted first argument
 * (options after it are fine). Template literals and concatenated prefixes
 * are dynamic and deliberately skipped. The lookbehind rejects `.at(`,
 * `format(` and `split(` style false positives while still accepting `i18n.t(`.
 */
const LITERAL_T_CALL = /(?:(?<![\w$.])|(?<=\bi18n\.))t\s*\(\s*(["'])([^"'\n]+)\1/g

/** A static key: dotted identifier segments, never ending in a separator. */
const KEY_SHAPE = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/
const isStaticKey = (key: string) => KEY_SHAPE.test(key) && !/[._-]$/.test(key)

export interface ScannedKey {
  key: string
  file: string
  line: number
}

/** Every literal t() key in one file, with its line for the report. */
export function extractLiteralKeys(content: string, file = ""): ScannedKey[] {
  const out: ScannedKey[] = []
  for (const m of content.matchAll(LITERAL_T_CALL)) {
    const key = m[2].trim()
    if (!isStaticKey(key)) continue
    const line = content.slice(0, m.index).split("\n").length
    out.push({ key, file, line })
  }
  return out
}

/**
 * TranslationKeyScanner::extractKeysFromJs — the looser heuristics the Laravel
 * scanner adds on top of the t() calls: any quoted dotted "group.key" literal
 * followed by `)`, `,` or whitespace.
 */
export function extractHeuristicKeys(content: string): string[] {
  const keys: string[] = []
  for (const m of content.matchAll(/['"`]([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)['"`]\s*(?:\)|,|\s)/gu)) {
    const key = m[1].trim()
    // A segment that is only digits means a decimal literal ("0.07em", "37.4220"),
    // never a translation path — these used to land in the bundles as junk keys.
    if (key.split(".").some((part) => /^\d+$/.test(part))) continue
    if (key.length > 2 && key.length < 120) keys.push(key)
  }
  return keys
}

export interface DiscoverOptions {
  /** Root to scan (default `<cwd>/src`). */
  root?: string
  /** Include the loose "group.key" heuristics (Laravel parity for i18n:scan). */
  heuristics?: boolean
}

/** TranslationKeyScanner::discoverKeys() over src/** — unique keys. */
export async function discoverKeys(options: DiscoverOptions = {}): Promise<string[]> {
  const root = options.root ?? path.join(process.cwd(), "src")
  const keys = new Set<string>()
  await walkSource(root, SOURCE_EXTENSIONS, async (file) => {
    if (isLocaleBundle(file)) return
    const content = await fs.readFile(file, "utf8")
    for (const k of extractLiteralKeys(content, file)) keys.add(k.key)
    if (options.heuristics) for (const k of extractHeuristicKeys(content)) keys.add(k)
  })
  return [...keys]
}

/** Same scan, but keeps file:line so the admin report can point at usages. */
export async function discoverKeyUsages(root = path.join(process.cwd(), "src")): Promise<{
  files: number
  usages: ScannedKey[]
}> {
  const usages: ScannedKey[] = []
  let files = 0
  await walkSource(root, SOURCE_EXTENSIONS, async (file) => {
    if (isLocaleBundle(file)) return
    files++
    const content = await fs.readFile(file, "utf8")
    usages.push(...extractLiteralKeys(content, path.relative(process.cwd(), file)))
  })
  return { files, usages }
}

/** TranslationKeyScanner::keyToDefaultEnglish(): "sidebar.dashboard_home" → "Dashboard Home". */
export function keyToDefaultEnglish(flatKey: string): string {
  const key = flatKey.includes(".") ? flatKey.slice(flatKey.lastIndexOf(".") + 1) : flatKey
  return key
    .replace(/[_-]/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(" ")
}

/**
 * Literals that look like translation keys but are not: realtime event names,
 * automation field paths, landing-section setting flags and doc-comment
 * examples. `discoverIndirectKeys` would otherwise report them as missing.
 */
export const NON_TRANSLATION_LITERALS = new Set([
  // An example file name shown in a placeholder, not a key.
  "invoice.pdf",
  "contact.country",
  "contact.language",
  // Webhook automation: payload field paths shown as placeholders, and the
  // WooCommerce topics offered as event-filter suggestions.
  "customer.first_name",
  "customer.last_name",
  "order.created",
  "order.updated",
  "message.sent",
  "message.status",
  "sidebar.dashboard_home",
])

/** Landing sections are stored as `landing.<section>_enabled` settings rows. */
const NON_TRANSLATION_PATTERNS = [/^landing\.[a-z_]+_enabled$/, /_$/]

export function isNonTranslationLiteral(key: string): boolean {
  if (NON_TRANSLATION_LITERALS.has(key)) return true
  return NON_TRANSLATION_PATTERNS.some((re) => re.test(key))
}

/** Any quoted dotted literal, with its line — the input to the indirect scan. */
const DOTTED_LITERAL = /["'`]([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)["'`]/g

/**
 * Keys that never appear inside a `t()` call because they are held in a const
 * table (`const COPY = { title: "some.copy_title" }`) and resolved later. The
 * t()-only scan cannot see these — and that is exactly how `auth.aside_*` and
 * `cron.task_*` shipped as raw keys on screen. Restricted to files that do
 * translate and to literals whose first segment is a real namespace, then
 * filtered through `isNonTranslationLiteral`.
 */
export async function discoverIndirectKeys(
  namespaces: ReadonlySet<string>,
  root = path.join(process.cwd(), "src")
): Promise<ScannedKey[]> {
  const out: ScannedKey[] = []
  await walkSource(root, SOURCE_EXTENSIONS, async (file) => {
    if (isLocaleBundle(file)) return
    const content = await fs.readFile(file, "utf8")
    if (!/useTranslation|react-i18next|getT\b|\bt\(/.test(content)) return
    for (const m of content.matchAll(DOTTED_LITERAL)) {
      const key = m[1]
      if (!namespaces.has(key.split(".")[0])) continue
      if (isNonTranslationLiteral(key)) continue
      out.push({ key, file, line: content.slice(0, m.index).split("\n").length })
    }
  })
  return out
}
