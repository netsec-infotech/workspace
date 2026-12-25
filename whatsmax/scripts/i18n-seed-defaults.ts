import { prisma } from "@/lib/db"
import { DEFAULT_LOCALES, discoverKeys, getFlatDictionary, keyToDefaultEnglish, putFlatDictionary } from "./_i18n"
import { SUCCESS, out, run } from "./_cli"

/**
 * `npm run i18n:seed-defaults` — mirrors I18nSeedDefaultsCommand
 * (LocaleSeeder + TranslationSeeder): upserts the default locales, then makes
 * sure every discovered key exists in src/i18n/locales/en.json and every other
 * locale file, falling back to the English text (Laravel's
 * FallbackTranslationProvider does the same when no MT provider is bound).
 */
run(async () => {
  out.info("Seeding locales...")
  for (const row of DEFAULT_LOCALES) {
    const data = { ...row, enabled: true, flag: null as string | null }
    await prisma.locale.upsert({ where: { code: row.code }, create: data, update: data })
  }
  // Exactly one default locale.
  await prisma.locale.updateMany({ where: { code: { not: "en" } }, data: { is_default: false } })

  out.info("Seeding/syncing translations...")
  const keys = await discoverKeys()
  const codes = (await prisma.locale.findMany({ select: { code: true } })).map((l) => l.code)
  const en = "en"

  const enFlat = await getFlatDictionary(en)
  for (const key of keys) enFlat[key] = enFlat[key] ?? keyToDefaultEnglish(key)
  await putFlatDictionary(en, enFlat)

  for (const code of codes) {
    if (code === en) continue
    const flat = await getFlatDictionary(code)
    for (const key of Object.keys(enFlat)) {
      if ((flat[key] ?? "") === "") flat[key] = enFlat[key]
    }
    await putFlatDictionary(code, flat)
  }

  out.info("Done. Run npm run i18n:scan -- --sync anytime to add new keys from code.")
  return SUCCESS
})
