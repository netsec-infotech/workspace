import { describe, it, expect } from "vitest"
import en from "@/i18n/locales/en.json"
import {
  CATEGORY_LABEL_KEYS,
  CATEGORY_ORDER,
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
  MEDIA_TYPES,
  NODE_DEFS,
  STATUS_BADGE,
  TRIGGER_DEFS,
  UPDATE_FIELDS,
  summarizeConfig,
  type Translate,
} from "@/components/automation/node-defs"

/**
 * The builder catalogue is a React-free data module that carries i18n keys
 * (Laravel: automation.node_<type>, automation.trigger_<value>, …) resolved
 * with t() at render time. Every key it references must exist in the bundle,
 * otherwise the palette/canvas would render raw keys.
 */
function lookup(key: string): unknown {
  return key.split(".").reduce<unknown>((cur, part) => {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      return (cur as Record<string, unknown>)[part]
    }
    return undefined
  }, en)
}

const expectKey = (key: string) => {
  expect(typeof lookup(key), `missing en.json key ${key}`).toBe("string")
}

describe("automation node catalogue i18n keys", () => {
  it("every node label + description key exists", () => {
    for (const def of Object.values(NODE_DEFS)) {
      expect(def.labelKey).toBe(`automation.node_${def.type}`)
      expectKey(def.labelKey)
      expectKey(def.descriptionKey)
    }
  })

  it("every trigger label + description key exists", () => {
    for (const def of TRIGGER_DEFS) {
      expectKey(def.labelKey)
      expectKey(def.descriptionKey)
    }
  })

  it("category headings, option lists and status badges resolve", () => {
    for (const cat of CATEGORY_ORDER) expectKey(CATEGORY_LABEL_KEYS[cat])
    for (const list of [CONDITION_FIELDS, CONDITION_OPERATORS, UPDATE_FIELDS, MEDIA_TYPES]) {
      for (const opt of list) expectKey(opt.labelKey)
    }
    for (const badge of Object.values(STATUS_BADGE)) expectKey(badge.labelKey)
  })
})

describe("summarizeConfig", () => {
  const t: Translate = (key, vars) =>
    `${key}${vars ? `:${Object.values(vars).join(",")}` : ""}`

  it("translates the campaign / sequence / unassigned summaries through t()", () => {
    expect(summarizeConfig("add_to_campaign", { campaign_id: 7 }, t)).toBe(
      "automation.campaign_ref:7"
    )
    expect(summarizeConfig("send_sequence", { steps: [{}, {}] }, t)).toBe(
      "automation.seq_steps:2"
    )
    expect(summarizeConfig("assign_agent", {}, t)).toBe("automation.assign_unassigned")
    expectKey("automation.campaign_ref")
    expectKey("automation.seq_steps")
    expectKey("automation.assign_unassigned")
  })

  it("keeps raw config values (not translated) for plain summaries", () => {
    expect(summarizeConfig("add_tag", { tag: "vip" }, t)).toBe("vip")
    expect(summarizeConfig("send_message", { body: "hello" }, t)).toBe("hello")
    expect(summarizeConfig("unknown_type", {}, t)).toBe("")
  })
})
