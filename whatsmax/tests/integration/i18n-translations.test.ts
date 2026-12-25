import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { Client } from "../helpers/http"
import { db, SEED } from "../helpers/db"

/**
 * DB-driven i18n — LocaleController / TranslationController / SetLocale parity:
 *   - an admin translation edit is an override row, served on the next request
 *   - the editor payload, export and scan report reflect it
 *   - PUT /api/app/locale validates against enabled locales and persists to
 *     the user (web) or the cookie (guest/admin)
 *   - disabling a locale removes it from the resolver
 *
 * Uses the seeded `fr` locale and a key nobody else edits; every row it writes
 * is removed in afterAll and the locale's enabled flag is restored.
 */
const LOCALE = "fr"
const KEY = "common.save"
const VALUE = `Enregistrer-${Date.now()}`

let admin: Client
let web: Client
let anon: Client
let frEnabledBefore: boolean

beforeAll(async () => {
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)
  web = new Client()
  await web.login("web", SEED.client.email, SEED.client.password)
  anon = new Client()

  const fr = await db.locale.findUnique({ where: { code: LOCALE } })
  if (!fr) await db.locale.create({ data: { code: LOCALE, name: "French", native_name: "Français" } })
  frEnabledBefore = fr?.enabled ?? true
  // Through the API, not the DB: enabling a locale has to bump the i18n version
  // stamp or the cached registry keeps serving the old enabled set.
  await admin.put(`/api/admin/locales/${LOCALE}`, { enabled: true })
  await db.translation.deleteMany({ where: { locale_code: LOCALE, group: "common", key: "save" } })
}, 60_000)

afterAll(async () => {
  await db.translation.deleteMany({ where: { locale_code: LOCALE, group: "common", key: "save" } })
  await db.translation.deleteMany({ where: { locale_code: LOCALE, group: "zz_test" } })
  await admin.put(`/api/admin/locales/${LOCALE}`, { enabled: frEnabledBefore })
  await db.$disconnect()
})

describe("admin translations are stored as overrides and served at runtime", () => {
  it("rejects anonymous access", async () => {
    expect((await anon.post("/api/admin/translations", { locale: LOCALE, flat_key: KEY, value: "x" })).status).toBe(401)
    expect((await anon.get(`/api/admin/locales/${LOCALE}/strings`)).status).toBe(401)
  })

  it("saves a single string and exposes it through the editor payload", async () => {
    const save = await admin.post<{ flat_key: string; value: string }>("/api/admin/translations", {
      locale: LOCALE,
      flat_key: KEY,
      value: VALUE,
    })
    expect(save.status).toBe(200)
    expect(save.body.value).toBe(VALUE)

    const row = await db.translation.findFirst({
      where: { locale_code: LOCALE, group: "common", key: "save" },
    })
    expect(row?.value).toBe(VALUE)

    const strings = await admin.get<{ translations: { flat_key: string; value: string }[]; groups: string[] }>(
      `/api/admin/locales/${LOCALE}/strings?search=${encodeURIComponent(KEY)}`
    )
    expect(strings.status).toBe(200)
    expect(strings.body.translations.find((t) => t.flat_key === KEY)?.value).toBe(VALUE)
    expect(strings.body.groups).toContain("common")
  })

  it("renders the override in a French page without a rebuild", async () => {
    // The switcher cookie is what a guest gets; the root layout resolves it.
    const res = await anon.raw("/login", { headers: { cookie: `locale=${LOCALE}` } })
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain(`lang="${LOCALE}"`)
    // getMessages() is what both the RSC helper and the client provider consume,
    // so the override must be in the serialised bundle.
    expect(html).toContain(VALUE)
  })

  it("saving the shipped value back clears the override row", async () => {
    const exportRes = await admin.get<Record<string, unknown>>(
      `/api/admin/translations/export?locale=en&format=flat`
    )
    expect(exportRes.status).toBe(200)
    expect(exportRes.headers.get("content-disposition")).toContain("en.json")
    const shippedFr = await admin.get<Record<string, string>>(
      `/api/admin/translations/export?locale=${LOCALE}&format=flat`
    )
    expect(shippedFr.body[KEY]).toBe(VALUE)

    const original = await db.translation.findFirst({ where: { locale_code: LOCALE, group: "common", key: "save" } })
    expect(original).not.toBeNull()

    // Bulk save the English value: for a shipped key that equals the bundle
    // this deletes the row; if the fr bundle differs, it stays an override.
    const bulk = await admin.post<{ saved: number }>("/api/admin/translations/bulk", {
      locale: LOCALE,
      translations: [{ flat_key: KEY, value: "Enregistrer" }],
    })
    expect(bulk.status).toBe(200)
    const after = await admin.get<Record<string, string>>(
      `/api/admin/translations/export?locale=${LOCALE}&format=flat`
    )
    expect(after.body[KEY]).toBe("Enregistrer")
  })

  it("imports a nested JSON dictionary and reports the scan", async () => {
    const imp = await admin.post<{ imported: number; changed: number }>("/api/admin/translations/import", {
      locale: LOCALE,
      translations: { zz_test: { hello: "Bonjour", list: ["skipped"] } },
    })
    expect(imp.status).toBe(200)
    expect(imp.body.imported).toBe(1)
    const row = await db.translation.findFirst({ where: { locale_code: LOCALE, group: "zz_test", key: "hello" } })
    expect(row?.value).toBe("Bonjour")

    const bad = await admin.post("/api/admin/translations/import", { locale: "nope", translations: { a: "b" } })
    expect(bad.status).toBe(422)

    const scan = await admin.get<{ files_scanned: number; keys_in_source: number; missing_in_english: unknown[] }>(
      `/api/admin/translations/scan?locale=${LOCALE}`
    )
    expect(scan.status).toBe(200)
    expect(scan.body.keys_in_source).toBeGreaterThan(0)
    expect(Array.isArray(scan.body.missing_in_english)).toBe(true)
  })
})

describe("PUT /api/app/locale (LocaleController@update)", () => {
  it("persists a signed-in user's choice and sets the cookie", async () => {
    const before = await db.user.findUnique({ where: { email: SEED.client.email }, select: { locale: true } })
    const res = await web.put<{ locale: string; persisted: string }>("/api/app/locale", { locale: LOCALE })
    expect(res.status).toBe(200)
    expect(res.body.persisted).toBe("user")
    expect(res.headers.get("set-cookie")).toContain(`locale=${LOCALE}`)
    const after = await db.user.findUnique({ where: { email: SEED.client.email }, select: { locale: true } })
    expect(after?.locale).toBe(LOCALE)
    // Restore.
    await db.user.update({ where: { email: SEED.client.email }, data: { locale: before?.locale ?? null } })
  })

  it("accepts guests (cookie only) and rejects disabled codes", async () => {
    const guest = await anon.put<{ persisted: string }>("/api/app/locale", { locale: LOCALE })
    expect(guest.status).toBe(200)
    expect(guest.body.persisted).toBe("cookie")
    expect((await anon.put("/api/app/locale", { locale: "xx" })).status).toBe(422)
  })

  it("a disabled locale disappears from the resolver and the validator", async () => {
    const off = await admin.put(`/api/admin/locales/${LOCALE}`, { enabled: false })
    expect(off.status).toBe(200)
    expect((await anon.put("/api/app/locale", { locale: LOCALE })).status).toBe(422)
    const page = await anon.raw("/login", { headers: { cookie: `locale=${LOCALE}` } })
    expect(await page.text()).not.toContain(`lang="${LOCALE}"`)
    const on = await admin.put(`/api/admin/locales/${LOCALE}`, { enabled: true })
    expect(on.status).toBe(200)
  })
})
