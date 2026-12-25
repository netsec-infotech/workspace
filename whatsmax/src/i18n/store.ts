import "server-only"
import { prisma } from "@/lib/db"
import { loadShippedBundle } from "./bundles"
import { i18nVersion, invalidateI18nCache, versionedMemo } from "./cache"
import {
  flatten,
  joinFlatKey,
  splitFlatKey,
  type FlatDictionary,
} from "./dictionary"

/**
 * Translation storage — the port of I18nFileService's read/write half.
 *
 * Laravel rewrites resources/js/locales/{code}.json from the admin editor. A
 * Next production build bundles those files, so the port keeps the shipped
 * bundle read-only and stores admin edits in the `translations` table (the same
 * table Laravel's Translation model uses) as overrides:
 *
 *   effective(code) = shipped(code) ⊕ overrides(code)
 *
 * Only keys that differ from the shipped bundle are persisted, so editing a
 * string back to its original clears the row. Every write bumps the i18n
 * version stamp so cached dictionaries and registries rebuild.
 */

const shippedMemo = new Map<string, FlatDictionary>()
const overridesMemo = versionedMemo<FlatDictionary>()

/** Flat view of the shipped bundle ({} when none ships for the code). */
export async function getShippedFlat(code: string): Promise<FlatDictionary> {
  const key = code.toLowerCase()
  const hit = shippedMemo.get(key)
  if (hit) return hit
  const bundle = await loadShippedBundle(key)
  const flat = bundle ? flatten(bundle) : {}
  shippedMemo.set(key, flat)
  return flat
}

/** Flat DB overrides for a locale (Translation::fullDictionaryForLocale). */
export async function getOverrides(code: string): Promise<FlatDictionary> {
  const key = code.toLowerCase()
  const version = await i18nVersion()
  const hit = overridesMemo.get(version, key)
  if (hit) return hit
  let flat: FlatDictionary = {}
  try {
    const rows = await prisma.translation.findMany({
      where: { locale_code: key },
      select: { group: true, key: true, value: true },
    })
    flat = {}
    for (const row of rows) flat[joinFlatKey(row.group, row.key)] = row.value ?? ""
  } catch {
    // Table unreachable (build, scripts) — behave as "no overrides".
  }
  return overridesMemo.set(version, key, flat)
}

/** Effective flat dictionary: shipped bundle with DB overrides applied. */
export async function getFlatDictionary(code: string): Promise<FlatDictionary> {
  const [shipped, overrides] = await Promise.all([getShippedFlat(code), getOverrides(code)])
  return { ...shipped, ...overrides }
}

const CHUNK = 400

/**
 * Persist a full flat dictionary for a locale (I18nFileService::putFlatDictionary).
 * Only keys whose effective value changes are written: a value equal to the
 * shipped bundle deletes its override row, anything else upserts one.
 * Returns the number of keys whose effective value changed.
 */
export async function putFlatDictionary(code: string, flat: FlatDictionary): Promise<number> {
  const locale_code = code.toLowerCase()
  const [shipped, current] = await Promise.all([getShippedFlat(locale_code), getFlatDictionary(locale_code)])

  const deletes: { group: string; key: string }[] = []
  const creates: { group: string; key: string; locale_code: string; value: string }[] = []

  for (const [flatKey, raw] of Object.entries(flat)) {
    const value = raw ?? ""
    if (flatKey in current && current[flatKey] === value) continue
    const { group, key } = splitFlatKey(flatKey)
    if (group.length > 64 || key.length > 255) continue
    // Any changed key first drops its old row; a non-shipped value re-creates it.
    deletes.push({ group, key })
    if (!(flatKey in shipped) || shipped[flatKey] !== value) {
      creates.push({ group, key, locale_code, value })
    }
  }

  if (deletes.length === 0) return 0

  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < deletes.length; i += CHUNK) {
      await tx.translation.deleteMany({
        where: { locale_code, OR: deletes.slice(i, i + CHUNK) },
      })
    }
    for (let i = 0; i < creates.length; i += CHUNK) {
      await tx.translation.createMany({ data: creates.slice(i, i + CHUNK) })
    }
  })

  await invalidateI18nCache()
  return deletes.length
}

/** Remove every override for a locale (used when a locale row is deleted). */
export async function clearOverrides(code: string): Promise<void> {
  await prisma.translation.deleteMany({ where: { locale_code: code.toLowerCase() } })
  await invalidateI18nCache()
}

/** All flat keys — English is the source of truth for the key list. */
export async function allKeys(): Promise<string[]> {
  return Object.keys(await getFlatDictionary("en"))
}
