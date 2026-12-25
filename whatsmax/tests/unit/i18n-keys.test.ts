import { describe, it, expect } from "vitest"
import { promises as fs } from "node:fs"
import path from "node:path"
import { flatten } from "@/i18n/dictionary"
import { discoverIndirectKeys, extractLiteralKeys, walkSource } from "@/i18n/scanner"

/**
 * Translation-key gate: every literal `t("…")` / `t('…')` key used in
 * src/**\/*.{ts,tsx} must exist in the English bundle as a dotted path.
 * Dynamic keys (template literals, variables) are skipped — they cannot be
 * verified statically. The failure message lists every missing key with its
 * usage so the sweep agents can add it to src/i18n/locales/en.json.
 */

const SRC = path.join(process.cwd(), "src")
const EN = path.join(SRC, "i18n", "locales", "en.json")

/** i18next plural/context suffixes resolve `key` → `key_one` / `key_other`. */
function existsInBundle(key: string, flat: Record<string, string>, nested: Record<string, unknown>): boolean {
  if (key in flat) return true
  if (`${key}_one` in flat || `${key}_other` in flat) return true
  // A key may address a whole namespace object (t("nav", { returnObjects: true })).
  let cursor: unknown = nested
  for (const part of key.split(".")) {
    if (typeof cursor !== "object" || cursor === null || !(part in (cursor as object))) return false
    cursor = (cursor as Record<string, unknown>)[part]
  }
  return true
}

describe("i18n keys", () => {
  it("every literal t() key in src/** exists in en.json", async () => {
    const nested = JSON.parse(await fs.readFile(EN, "utf8")) as Record<string, unknown>
    const flat = flatten(nested)

    const missing: string[] = []
    let scannedFiles = 0
    let scannedKeys = 0
    await walkSource(SRC, ["ts", "tsx"], async (file) => {
      if (file.includes(`${path.sep}i18n${path.sep}locales${path.sep}`)) return
      scannedFiles++
      const content = await fs.readFile(file, "utf8")
      for (const { key, line } of extractLiteralKeys(content, file)) {
        scannedKeys++
        if (!existsInBundle(key, flat, nested)) {
          missing.push(`${key}  (${path.relative(process.cwd(), file)}:${line})`)
        }
      }
    })

    expect(scannedFiles).toBeGreaterThan(0)
    expect(scannedKeys).toBeGreaterThan(0)
    expect(
      missing,
      `\n${missing.length} translation key(s) missing from src/i18n/locales/en.json:\n  ${[...new Set(missing)].sort().join("\n  ")}\n`
    ).toEqual([])
  })

  /*
   * Second gate: keys held in a const table and resolved later
   * (`const COPY = { title: "some.copy_title" }`). The t()-only scan
   * above cannot see those, which is how auth.aside_* and cron.task_* reached
   * production rendering their own key path on screen.
   */
  it("every indirect key literal in src/** exists in en.json", async () => {
    const nested = JSON.parse(await fs.readFile(EN, "utf8")) as Record<string, unknown>
    const flat = flatten(nested)
    const namespaces = new Set(Object.keys(nested))

    const missing = new Set<string>()
    for (const { key, file, line } of await discoverIndirectKeys(namespaces, SRC)) {
      if (!existsInBundle(key, flat, nested)) {
        missing.add(`${key}  (${path.relative(process.cwd(), file)}:${line})`)
      }
    }

    expect(
      [...missing].sort(),
      `\n${missing.size} indirect translation key(s) missing from src/i18n/locales/en.json.\nAdd them, or list them in NON_TRANSLATION_LITERALS if they are not translation keys:\n  ${[...missing].sort().join("\n  ")}\n`
    ).toEqual([])
  })
})
