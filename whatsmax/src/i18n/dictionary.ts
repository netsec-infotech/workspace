/**
 * Pure dictionary helpers — port of the flatten/unflatten half of
 * app/Services/I18n/I18nFileService.php plus the English-backfill merge the
 * runtime needs. No I/O here so the unit suite can exercise it directly.
 */

export type Messages = Record<string, unknown>
export type FlatDictionary = Record<string, string>

export function isPlainObject(value: unknown): value is Messages {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * ["common" => ["save" => "Save"]] → ["common.save" => "Save"].
 * List values are skipped (I18nFileService::flatten) so a malformed leaf can
 * never reach the editor table as a non-string.
 */
export function flatten(nested: Messages, prefix = "", out: FlatDictionary = {}): FlatDictionary {
  for (const [k, v] of Object.entries(nested)) {
    const key = prefix === "" ? k : `${prefix}.${k}`
    if (isPlainObject(v)) flatten(v, key, out)
    else if (Array.isArray(v)) continue
    else out[key] = v === null || v === undefined ? "" : String(v)
  }
  return out
}

/** ["common.save" => "Save"] → ["common" => ["save" => "Save"]]. */
export function unflatten(flat: FlatDictionary): Messages {
  const out: Messages = {}
  for (const [flatKey, value] of Object.entries(flat)) {
    const parts = flatKey.split(".")
    let cursor = out
    for (let i = 0; i < parts.length - 1; i++) {
      const next = cursor[parts[i]]
      if (!isPlainObject(next)) cursor[parts[i]] = {}
      cursor = cursor[parts[i]] as Messages
    }
    cursor[parts[parts.length - 1]] = value
  }
  return out
}

/**
 * Overlay `override` on `fallback`, recursing into nested namespaces. i18next's
 * `fallbackLng` only fires for a *registered* bundle and both consumers
 * (I18nProvider, getT) register the active locale alone — so an untranslated
 * key would render its raw path. Merging here fixes client and server at once.
 */
export function mergeWithFallback(fallback: Messages, override: Messages): Messages {
  const out: Messages = { ...fallback }
  for (const [key, value] of Object.entries(override)) {
    const base = out[key]
    out[key] =
      isPlainObject(base) && isPlainObject(value) ? mergeWithFallback(base, value) : value
  }
  return out
}

/** Nested bundle + flat DB overrides → nested bundle (overrides win). */
export function applyOverrides(bundle: Messages, overrides: FlatDictionary): Messages {
  const keys = Object.keys(overrides)
  if (keys.length === 0) return bundle
  return mergeWithFallback(bundle, unflatten(overrides))
}

/**
 * Translation::getFlatKeyAttribute — rows are stored as (group, key) where the
 * group is the first dot segment ("app" for a bare key) and the key is the
 * rest, so `groups()` and the editor's namespace filter share one convention.
 */
export function splitFlatKey(flatKey: string): { group: string; key: string } {
  const i = flatKey.indexOf(".")
  if (i === -1) return { group: "app", key: flatKey }
  return { group: flatKey.slice(0, i), key: flatKey.slice(i + 1) }
}

export function joinFlatKey(group: string, key: string): string {
  return group === "app" ? key : `${group}.${key}`
}

/** Top-level namespaces of a flat dictionary (I18nFileService::groups). */
export function groupsOf(flat: FlatDictionary): string[] {
  const set = new Set<string>()
  for (const key of Object.keys(flat)) set.add(splitFlatKey(key).group)
  return Array.from(set).sort()
}

/**
 * "Missing" for a non-English locale = empty OR still identical to the English
 * source (LocaleController::index `translations_missing`).
 */
export function isMissingTranslation(locale: string, value: string, enValue: string): boolean {
  if (value === "") return true
  return locale !== "en" && value === enValue
}

/**
 * The subset of `flat` that differs from `shipped` — what the port persists as
 * DB overrides. Keys equal to the shipped bundle are dropped so an edit back to
 * the original clears its override row; keys unknown to the bundle are kept.
 */
export function diffAgainstShipped(
  flat: FlatDictionary,
  shipped: FlatDictionary
): { upserts: FlatDictionary; deletes: string[] } {
  const upserts: FlatDictionary = {}
  const deletes: string[] = []
  for (const [key, value] of Object.entries(flat)) {
    if (key in shipped && shipped[key] === value) deletes.push(key)
    else upserts[key] = value
  }
  return { upserts, deletes }
}
