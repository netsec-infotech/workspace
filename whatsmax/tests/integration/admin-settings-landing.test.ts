import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { Client } from "../helpers/http"
import { db, uniq, SEED } from "../helpers/db"
import { decrypt } from "@/lib/crypto"
import { LANDING_KEYS } from "@/modules/marketing/landing-settings"

/**
 * Admin → Settings (General / Firebase / Advanced) and Site content — the
 * ports of SystemSettingsController and LandingPageController — plus the
 * public surfaces that read them: the branded <title>, the landing master
 * switch redirect, the sitemap and CMS `:brand` substitution.
 *
 * The suite touches global rows (app_name, landing.page_enabled), so it
 * remembers what was there and hands it back through the API in afterAll.
 */

let admin: Client
let anon: Client
let originalName: string | null = null
let originalEnabled: string | null = null
let originalHeroTitle: string | null = null
const secretKey = `test.secret.${uniq("s")}`
const cmsSlug = uniq("brand-page").toLowerCase()
let cmsId: number | null = null

async function settingValue(key: string): Promise<string | null> {
  const row = await db.systemSetting.findUnique({ where: { key } })
  return row ? (row.value ?? "") : null
}

beforeAll(async () => {
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)
  anon = new Client()

  originalName = await settingValue("app_name")
  originalEnabled = await settingValue("landing.page_enabled")
  originalHeroTitle = await settingValue("landing.hero_title")
}, 60_000)

afterAll(async () => {
  await admin.put("/api/admin/settings/general", { app_name: originalName ?? "" })
  await admin.put("/api/admin/landing-page", {
    settings: {
      "landing.page_enabled": originalEnabled ?? "1",
      "landing.hero_title": originalHeroTitle ?? undefined,
    },
  })
  if (originalName === null) await db.systemSetting.deleteMany({ where: { key: "app_name" } })
  if (originalEnabled === null) {
    await db.systemSetting.deleteMany({ where: { key: "landing.page_enabled" } })
  }
  await db.systemSetting.deleteMany({ where: { key: secretKey } })
  if (cmsId) await db.cmsPage.deleteMany({ where: { id: cmsId } })
  await db.$disconnect()
})

describe("anonymous access", () => {
  it("is refused with 401", async () => {
    expect((await anon.get("/api/admin/settings/general")).status).toBe(401)
    expect((await anon.put("/api/admin/settings/general", { app_name: "x" })).status).toBe(401)
    expect((await anon.get("/api/admin/landing-page")).status).toBe(401)
    expect((await anon.put("/api/admin/landing-page", { settings: {} })).status).toBe(401)
  })
})

describe("general settings", () => {
  it("validates colours and the font whitelist like updateGeneral", async () => {
    const bad = await admin.put<{ errors: Record<string, string[]> }>("/api/admin/settings/general", {
      primary_color: "red",
      font_family: "comic-sans",
      support_email: "not-an-email",
    })
    expect(bad.status).toBe(422)
    expect(Object.keys(bad.body.errors)).toEqual(
      expect.arrayContaining(["primary_color", "font_family", "support_email"])
    )
  })

  it("stores the brand name under Laravel's key and the site title follows it", async () => {
    const name = `Brand ${uniq("n")}`
    const res = await admin.put("/api/admin/settings/general", { app_name: name })
    expect(res.status).toBe(200)
    expect(await settingValue("app_name")).toBe(name)

    const general = await admin.get<{ general: { app_name: string }; fonts: Record<string, string> }>(
      "/api/admin/settings/general"
    )
    expect(general.body.general.app_name).toBe(name)
    expect(general.body.fonts.inter).toBe("Inter")

    // The root layout renders the branded <title> (cache TTL is 30s, but the
    // save resets it in the web process).
    const login = await anon.get("/login")
    expect(login.status).toBe(200)
    expect(login.text).toContain(name)
  })

  it("rejects an invalid firebase toggle", async () => {
    const res = await admin.put("/api/admin/settings/firebase", { firebase_enabled: "yes" })
    expect(res.status).toBe(422)
  })
})

describe("advanced settings", () => {
  const plaintext = "super-secret-value-1234"

  it("encrypts is_secret values at rest and masks them on read", async () => {
    const res = await admin.put("/api/admin/settings", {
      settings: [{ key: secretKey, value: plaintext, is_secret: true, group: "tests" }],
    })
    expect(res.status).toBe(200)

    const stored = await settingValue(secretKey)
    expect(stored).not.toBe(plaintext)
    expect(decrypt(stored as string)).toBe(plaintext)

    const list = await admin.get<{ settings: { key: string; value: string }[] }>("/api/admin/settings")
    const row = list.body.settings.find((s) => s.key === secretKey)
    expect(row?.value).toMatch(/^•+$/)
  })

  it("keeps the stored secret when the mask or an empty value is echoed back", async () => {
    for (const value of ["••••••••", ""]) {
      const res = await admin.put("/api/admin/settings", {
        settings: [{ key: secretKey, value, is_secret: true, group: "tests" }],
      })
      expect(res.status).toBe(200)
      expect(decrypt((await settingValue(secretKey)) as string)).toBe(plaintext)
    }
  })
})

describe("site content", () => {
  it("returns the full Laravel key catalogue", async () => {
    const res = await admin.get<{ settings: Record<string, string>; defaults: Record<string, string> }>(
      "/api/admin/landing-page"
    )
    expect(res.status).toBe(200)
    const keys = Object.keys(res.body.settings)
    // Compared against the catalogue itself, not a hard-coded count: adding a
    // key used to leave this asserting a stale number until someone noticed.
    expect([...keys].sort()).toEqual([...LANDING_KEYS].sort())
    expect(keys.every((k) => k.startsWith("landing."))).toBe(true)
    expect(res.body.defaults["landing.seo_title"]).toContain(":brand")
  })

  it("persists keys one row each and ignores anything outside landing.*", async () => {
    const title = `Hero ${uniq("t")}`
    const res = await admin.put<{ saved: number }>("/api/admin/landing-page", {
      settings: { "landing.hero_title": title, "app_name": "should-not-change" },
    })
    expect(res.status).toBe(200)
    expect(res.body.saved).toBe(1)
    const row = await db.systemSetting.findUnique({ where: { key: "landing.hero_title" } })
    expect(row?.value).toBe(title)
    expect(row?.group).toBe("landing")
    expect(await settingValue("app_name")).not.toBe("should-not-change")

    // …and the public home page renders it.
    const home = await anon.get("/")
    expect(home.status).toBe(200)
    expect(home.text).toContain(title)
    expect(home.text).toContain('application/ld+json')
  })

  it("rejects a value over 5000 characters", async () => {
    const res = await admin.put("/api/admin/landing-page", {
      settings: { "landing.hero_title": "x".repeat(5001) },
    })
    expect(res.status).toBe(422)
  })

  it("redirects the marketing routes to login while disabled, but not contact", async () => {
    await admin.put("/api/admin/landing-page", { settings: { "landing.page_enabled": "0" } })

    for (const path of ["/", "/pricing", "/about", "/integrations", "/faq", "/use-cases"]) {
      const res = await anon.get(path)
      expect([302, 303, 307, 308], path).toContain(res.status)
      expect(res.headers.get("location") ?? "", path).toContain("/login")
    }
    expect((await anon.get("/contact")).status).toBe(200)

    const sitemap = await anon.get("/sitemap.xml")
    expect(sitemap.status).toBe(200)
    expect(sitemap.text).not.toContain("/pricing</loc>")
    expect(sitemap.text).toContain("/login</loc>")

    await admin.put("/api/admin/landing-page", { settings: { "landing.page_enabled": "1" } })
    expect((await anon.get("/pricing")).status).toBe(200)
    expect((await anon.get("/sitemap.xml")).text).toContain("/pricing</loc>")
  })
})

describe("cms pages", () => {
  it("resolves the :brand token on the public page", async () => {
    const created = await admin.post<{ id: number }>("/api/admin/cms-pages", {
      slug: cmsSlug,
      title: "About :brand",
      content: "<p>Welcome to :brand.</p>",
      meta_title: null,
      meta_description: null,
      published: true,
      layout: "legal",
    })
    expect(created.status).toBe(201)
    cmsId = created.body.id

    const general = await admin.get<{ general: { app_name: string } }>("/api/admin/settings/general")
    const name = general.body.general.app_name

    const page = await anon.get(`/p/${cmsSlug}`)
    expect(page.status).toBe(200)
    expect(page.text).not.toContain(":brand")
    expect(page.text).toContain(`Welcome to ${name}.`)
    expect(page.text).toContain('data-layout="legal"')
  })
})
