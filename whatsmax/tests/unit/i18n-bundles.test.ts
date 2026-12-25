import { describe, it, expect } from "vitest"
import { promises as fs } from "node:fs"
import path from "node:path"
import { flatten } from "@/i18n/dictionary"
import { locales } from "@/i18n/config"

/**
 * Bundle hygiene: `npm run i18n:scan -- --sync` writes discovered keys straight
 * into src/i18n/locales/*.json, and an over-eager heuristic once wrote decimal
 * literals ("0.07em"), template-literal fragments scraped out of doc comments
 * ("inbox.status_${s}") and Laravel route names into every bundle. This gate
 * keeps them out and keeps every shipped bundle a subset of the English one,
 * so a stale key can never outlive the English source it fell back to.
 */

const LOC = path.join(process.cwd(), "src", "i18n", "locales")

async function bundle(code: string): Promise<Record<string, string>> {
  return flatten(JSON.parse(await fs.readFile(path.join(LOC, `${code}.json`), "utf8")))
}

describe("i18n bundles", () => {
  it("every shipped locale has a JSON file", async () => {
    const files = (await fs.readdir(LOC)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))
    expect([...locales].sort()).toEqual(files.sort())
  })

  it.each([...locales])("%s has no malformed keys", async (code) => {
    const bad = Object.keys(await bundle(code)).filter(
      (key) =>
        key.includes("${") ||
        key.includes("`") ||
        key.split(".").some((part) => part === "" || /^\d+$/.test(part))
    )
    expect(bad, `${code}.json has junk keys: ${bad.join(", ")}`).toEqual([])
  })

  it.each([...locales].filter((c) => c !== "en"))("%s defines no key absent from en.json", async (code) => {
    const en = await bundle("en")
    const orphans = Object.keys(await bundle(code)).filter((key) => !(key in en))
    expect(
      orphans,
      `${code}.json has ${orphans.length} key(s) the English bundle no longer defines: ${orphans.slice(0, 20).join(", ")}`
    ).toEqual([])
  })
})
