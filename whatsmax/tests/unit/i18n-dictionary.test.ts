import { describe, it, expect } from "vitest"
import {
  applyOverrides,
  diffAgainstShipped,
  flatten,
  groupsOf,
  isMissingTranslation,
  joinFlatKey,
  mergeWithFallback,
  splitFlatKey,
  unflatten,
} from "@/i18n/dictionary"

/**
 * I18nFileService::flatten / unflatten parity plus the runtime merge the port
 * adds (shipped bundle ⊕ DB overrides, English-backfilled).
 */
describe("i18n dictionary", () => {
  it("flattens nested bundles to dot keys and skips list leaves", () => {
    const flat = flatten({
      common: { save: "Save", nested: { deep: "Deep" } },
      list: ["a", "b"],
      bare: "Bare",
      empty: null,
    })
    expect(flat).toEqual({
      "common.save": "Save",
      "common.nested.deep": "Deep",
      bare: "Bare",
      empty: "",
    })
  })

  it("unflatten is the inverse of flatten", () => {
    const nested = { common: { save: "Save", nested: { deep: "Deep" } }, bare: "Bare" }
    expect(unflatten(flatten(nested))).toEqual(nested)
  })

  it("unflatten replaces a scalar in the path with an object", () => {
    expect(unflatten({ a: "x", "a.b": "y" })).toEqual({ a: { b: "y" } })
  })

  it("mergeWithFallback overlays recursively and keeps untouched English keys", () => {
    const en = { nav: { home: "Home", inbox: "Inbox" }, common: { save: "Save" } }
    const fr = { nav: { home: "Accueil" } }
    expect(mergeWithFallback(en, fr)).toEqual({
      nav: { home: "Accueil", inbox: "Inbox" },
      common: { save: "Save" },
    })
    // Inputs are not mutated.
    expect(en.nav.home).toBe("Home")
  })

  it("applyOverrides layers flat DB rows on a nested bundle (overrides win)", () => {
    const bundle = { nav: { home: "Home" }, common: { save: "Save" } }
    expect(applyOverrides(bundle, { "nav.home": "Start", "new.key": "New" })).toEqual({
      nav: { home: "Start" },
      common: { save: "Save" },
      new: { key: "New" },
    })
    expect(applyOverrides(bundle, {})).toBe(bundle)
  })

  it("shipped + overrides + English fallback compose in the runtime order", () => {
    const shippedEn = { nav: { home: "Home", inbox: "Inbox" } }
    const shippedFr = { nav: { home: "Accueil" } }
    const overridesFr = { "nav.inbox": "Boîte" }
    const en = applyOverrides(shippedEn, {})
    const fr = applyOverrides(shippedFr, overridesFr)
    expect(mergeWithFallback(en, fr)).toEqual({ nav: { home: "Accueil", inbox: "Boîte" } })
  })

  it("splits and joins flat keys with the Translation model convention", () => {
    expect(splitFlatKey("common.save")).toEqual({ group: "common", key: "save" })
    expect(splitFlatKey("inbox.filters.all")).toEqual({ group: "inbox", key: "filters.all" })
    expect(splitFlatKey("dashboard")).toEqual({ group: "app", key: "dashboard" })
    expect(joinFlatKey("app", "dashboard")).toBe("dashboard")
    expect(joinFlatKey("inbox", "filters.all")).toBe("inbox.filters.all")
  })

  it("groupsOf lists sorted top-level namespaces with 'app' for bare keys", () => {
    expect(groupsOf({ "nav.home": "", "common.save": "", bare: "" })).toEqual(["app", "common", "nav"])
  })

  it("isMissingTranslation treats empty or English-identical values as missing", () => {
    expect(isMissingTranslation("fr", "", "Save")).toBe(true)
    expect(isMissingTranslation("fr", "Save", "Save")).toBe(true)
    expect(isMissingTranslation("fr", "Enregistrer", "Save")).toBe(false)
    // English itself is never "missing" unless empty.
    expect(isMissingTranslation("en", "Save", "Save")).toBe(false)
    expect(isMissingTranslation("en", "", "")).toBe(true)
  })

  it("diffAgainstShipped keeps only values that differ from the bundle", () => {
    const shipped = { "nav.home": "Home", "nav.inbox": "Inbox" }
    const { upserts, deletes } = diffAgainstShipped(
      { "nav.home": "Home", "nav.inbox": "Mail", "new.key": "New" },
      shipped
    )
    expect(upserts).toEqual({ "nav.inbox": "Mail", "new.key": "New" })
    expect(deletes).toEqual(["nav.home"])
  })
})
