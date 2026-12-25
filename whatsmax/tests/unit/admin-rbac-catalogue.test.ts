import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { PERMISSIONS, PERMISSION_KEYS, SYSTEM_ROLES } from "@/lib/rbac-catalogue"
import { adminNav, filterNavByPermissions } from "@/config/nav"

/**
 * Static RBAC sweep. The catalogue must equal Laravel's PermissionSeeder, and
 * every admin route handler must guard itself with a key that exists in it —
 * a route checking an unseeded key can never be granted from the UI.
 */

const ADMIN_API = path.resolve(import.meta.dirname, "../../src/app/api/admin")
const ADMIN_PAGES = path.resolve(import.meta.dirname, "../../src/app/(admin)/admin")

/** Laravel gates these by login only (`routes/admin.php`: dashboard, search, impersonation stop). */
const LOGIN_ONLY = new Set(["search", "impersonation/stop"])

function walk(dir: string, name: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name), name) : e.name === name ? [path.join(dir, e.name)] : []
  )
}

const LARAVEL_KEYS = [
  "view_admins", "create_admins", "update_admins", "delete_admins", "view_admin_roles", "manage_admin_roles",
  "view_clients", "create_clients", "update_clients", "delete_clients",
  "view_subscriptions", "manage_subscriptions",
  "view_plans", "create_plans", "update_plans", "delete_plans",
  "view_payment_gateways", "manage_payment_gateways",
  "view_email_settings", "manage_email_settings",
  "view_currencies", "manage_currencies",
  "view_languages", "manage_languages",
  "view_settings", "manage_settings",
  "view_integrations", "manage_integrations",
]

/**
 * Deliberate addition to the Laravel set: signing in as a customer used to be
 * covered by `view_clients`, so read-only support staff could impersonate any
 * account. It is now its own permission.
 */
const ADDED_KEYS = ["impersonate_clients"]

describe("permission catalogue", () => {
  it("is Laravel's PermissionSeeder set plus the documented additions", () => {
    expect([...PERMISSION_KEYS].sort()).toEqual([...LARAVEL_KEYS, ...ADDED_KEYS].sort())
    expect(new Set(PERMISSION_KEYS).size).toBe(PERMISSIONS.length)
  })

  it("seeds the three Laravel roles, only super-admin being a system role", () => {
    expect(SYSTEM_ROLES.map((r) => r.key)).toEqual(["super-admin", "ADMIN", "SUPPORT"])
    expect(SYSTEM_ROLES.filter((r) => r.is_system).map((r) => r.key)).toEqual(["super-admin"])
  })
})

describe("admin API routes", () => {
  const files = walk(ADMIN_API, "route.ts")

  it("finds the admin route files", () => {
    expect(files.length).toBeGreaterThan(70)
  })

  for (const file of files) {
    const rel = path.relative(ADMIN_API, path.dirname(file))
    if (LOGIN_ONLY.has(rel)) continue
    it(`${rel} guards every handler with a catalogue key`, () => {
      const src = fs.readFileSync(file, "utf8")
      const marks = [...src.matchAll(/export const (GET|POST|PUT|PATCH|DELETE) = /g)]
      expect(marks.length, "no handlers exported").toBeGreaterThan(0)
      marks.forEach((m, i) => {
        const seg = src.slice(m.index, i + 1 < marks.length ? marks[i + 1].index : src.length)
        const call = seg.match(/requirePermission\(\s*(?:\w+\.id\s*,\s*)?(\[[^\]]*\]|"[^"]*")/)
        expect(call, `${rel} ${m[1]} has no requirePermission()`).toBeTruthy()
        const keys = [...call![1].matchAll(/"([^"]+)"/g)].map((k) => k[1])
        expect(keys.length).toBeGreaterThan(0)
        for (const k of keys) expect(PERMISSION_KEYS, `${rel} ${m[1]} checks "${k}"`).toContain(k)
      })
    })
  }
})

describe("admin pages", () => {
  for (const file of walk(ADMIN_PAGES, "page.tsx")) {
    const rel = path.relative(ADMIN_PAGES, path.dirname(file))
    if (rel === "") continue // dashboard: any authenticated admin, as in Laravel
    it(`${rel} guards with a catalogue permission`, () => {
      const src = fs.readFileSync(file, "utf8")
      const call = src.match(/requirePermissionPage\(\s*(\[[^\]]*\]|"[^"]*")/)
      expect(call, `${rel} has no requirePermissionPage()`).toBeTruthy()
      for (const k of [...call![1].matchAll(/"([^"]+)"/g)].map((x) => x[1])) {
        expect(PERMISSION_KEYS).toContain(k)
      }
    })
  }
})

describe("admin sidebar", () => {
  const hrefs = (keys: string[]) => filterNavByPermissions(adminNav, keys).flatMap((g) => g.items.map((i) => i.href))

  it("only uses catalogue keys", () => {
    for (const item of adminNav.flatMap((g) => g.items)) {
      const keys = item.permission ? [item.permission].flat() : []
      for (const k of keys) expect(PERMISSION_KEYS, item.href).toContain(k)
    }
  })

  it("shows only the dashboard to an admin without permissions", () => {
    expect(hrefs([])).toEqual(["/admin"])
  })

  it("shows everything to a super admin", () => {
    expect(hrefs(["*"]).length).toBe(adminNav.flatMap((g) => g.items).length)
  })

  it("filters by any-of, mirroring permission / permissionAlt", () => {
    expect(hrefs(["manage_admin_roles"])).toContain("/admin/roles")
    const support = hrefs(["view_clients", "view_subscriptions"])
    expect(support).toEqual(["/admin", "/admin/clients", "/admin/subscriptions"])
  })
})
