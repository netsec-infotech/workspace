import { prisma } from "@/lib/db"
import { discoverKeys, getFlatDictionary, keyToDefaultEnglish, putFlatDictionary } from "./_i18n"
import { SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run i18n:scan -- [--sync] [--locale=<code>]` — mirrors I18nScanCommand.
 * Scans src/ for translation keys and, with --sync, adds the missing ones to
 * src/i18n/locales/*.json (English gets a humanised default, other locales the
 * English text).
 */
const opts = flags({ sync: { type: "boolean", default: false }, locale: { type: "string" } })

run(async () => {
  const keys = await discoverKeys()
  out.info(`Discovered ${keys.length} translation keys.`)

  if (!opts.sync) {
    out.line(keys.slice(0, 50).join("\n"))
    if (keys.length > 50) out.line(`... and ${keys.length - 50} more. Use --sync to sync to JSON files.`)
    return SUCCESS
  }

  let locales = opts.locale
    ? (await prisma.locale.findMany({ where: { code: opts.locale }, select: { code: true } })).map((l) => l.code)
    : (await prisma.locale.findMany({ select: { code: true } })).map((l) => l.code)
  if (opts.locale && locales.length === 0) locales = [opts.locale]
  if (locales.length === 0) {
    locales = ["en"]
    out.warn("No locales in DB; syncing to en only. Run npm run i18n:seed-defaults first for more.")
  }

  const en = "en"
  const enFlat = await getFlatDictionary(en)
  for (const key of keys) enFlat[key] = enFlat[key] ?? keyToDefaultEnglish(key)
  await putFlatDictionary(en, enFlat)

  for (const code of locales) {
    if (code === en) continue
    const flat = await getFlatDictionary(code)
    for (const key of keys) {
      if ((flat[key] ?? "") === "") flat[key] = enFlat[key] ?? keyToDefaultEnglish(key)
    }
    await putFlatDictionary(code, flat)
  }

  out.info(`Synced ${keys.length} keys to JSON for ${locales.length} locale(s).`)
  return SUCCESS
})
