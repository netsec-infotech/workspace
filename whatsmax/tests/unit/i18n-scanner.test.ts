import { describe, it, expect } from "vitest"
import { extractHeuristicKeys, extractLiteralKeys, keyToDefaultEnglish } from "@/i18n/scanner"

/** TranslationKeyScanner parity for the key discovery used by scan/report/gate. */
describe("i18n scanner", () => {
  it("extracts literal t() keys, including the first argument of calls with options", () => {
    const src = [
      `const a = t("nav.home")`,
      `const b = t('common.save', { count: 2 })`,
      `const c = i18n.t("inbox.title")`,
      `const d = t(\`inbox.\${status}\`)`, // dynamic — skipped
      `const e = format("x.y")`, // not t()
      `const f = list.at("z.w")`, // not t()
      `const g = str.split(".")`,
      `const h = t( "spaced.key" )`,
    ].join("\n")
    const keys = extractLiteralKeys(src, "file.tsx")
    expect(keys.map((k) => k.key)).toEqual(["nav.home", "common.save", "inbox.title", "spaced.key"])
    expect(keys[1]).toEqual({ key: "common.save", file: "file.tsx", line: 2 })
  })

  it("keeps the loose group.key heuristics for CLI parity", () => {
    expect(extractHeuristicKeys(`x("common.save") y("a.b.c", 1) z("noDot")`)).toEqual([
      "common.save",
      "a.b.c",
    ])
  })

  it("humanises a key into a default English label", () => {
    expect(keyToDefaultEnglish("sidebar.dashboard_home")).toBe("Dashboard Home")
    expect(keyToDefaultEnglish("save-all")).toBe("Save All")
    expect(keyToDefaultEnglish("bare")).toBe("Bare")
  })
})
