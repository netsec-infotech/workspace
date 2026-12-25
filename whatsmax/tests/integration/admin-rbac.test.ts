import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Admin RBAC sweep (mirrors the `permission:` middleware in routes/admin.php).
 *
 * A logged-in admin whose role grants nothing must be refused on every admin
 * area — not only on the handful of routes that happened to call
 * requirePermission before the sweep. The permission check runs before any
 * lookup or validation, so placeholder ids and empty bodies still yield 403.
 */

const PASSWORD = "Str0ng-Passw0rd"
const MISSING = 999_999_999

let limited: Client
let support: Client
let inactive: Client
const adminIds: number[] = []
const roleIds: number[] = []

async function makeAdmin(label: string, permissionKeys: string[], status = "ACTIVE") {
  const email = `${uniq(label)}@whatsmax.test`
  const admin = await db.adminUser.create({
    data: { name: label, email, password: await bcrypt.hash(PASSWORD, 10), status: "ACTIVE" },
  })
  const role = await db.role.create({
    data: { key: uniq("RBAC").toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 40), name: `${label} role` },
  })
  adminIds.push(admin.id)
  roleIds.push(role.id)
  await db.adminRole.create({ data: { admin_user_id: admin.id, role_id: role.id } })
  if (permissionKeys.length) {
    const perms = await db.permission.findMany({ where: { key: { in: permissionKeys } } })
    expect(perms.length, "permission catalogue must be seeded").toBe(permissionKeys.length)
    await db.rolePermission.createMany({
      data: perms.map((p) => ({ role_id: role.id, permission_id: p.id })),
    })
  }
  const client = new Client()
  await client.login("admin", email, PASSWORD)
  if (status !== "ACTIVE") await db.adminUser.update({ where: { id: admin.id }, data: { status } })
  return { client, admin, role }
}

beforeAll(async () => {
  limited = (await makeAdmin("rbac-none", [])).client
  support = (await makeAdmin("rbac-support", ["view_clients", "view_subscriptions"])).client
  // Logged in while active, then deactivated — RequirePermission.php:27-32.
  inactive = (await makeAdmin("rbac-inactive", ["view_clients"], "INACTIVE")).client
}, 120_000)

afterAll(async () => {
  await db.adminRole.deleteMany({ where: { admin_user_id: { in: adminIds } } })
  await db.rolePermission.deleteMany({ where: { role_id: { in: roleIds } } })
  await db.role.deleteMany({ where: { id: { in: roleIds } } })
  await db.adminUser.deleteMany({ where: { id: { in: adminIds } } })
})

type Method = "get" | "post" | "put" | "delete"
const MUTATIONS: Array<[Method, string]> = [
  // Admin management
  ["post", "/api/admin/admins"],
  ["put", `/api/admin/admins/${MISSING}`],
  ["delete", `/api/admin/admins/${MISSING}`],
  ["post", `/api/admin/admins/${MISSING}/toggle-status`],
  ["put", `/api/admin/admins/${MISSING}/roles`],
  ["post", "/api/admin/roles"],
  ["put", `/api/admin/roles/${MISSING}`],
  ["delete", `/api/admin/roles/${MISSING}`],
  ["put", `/api/admin/roles/${MISSING}/permissions`],
  ["post", "/api/admin/permissions"],
  ["delete", `/api/admin/permissions/${MISSING}`],
  // Clients
  ["post", "/api/admin/clients"],
  ["put", `/api/admin/clients/${MISSING}`],
  ["delete", `/api/admin/clients/${MISSING}`],
  ["post", `/api/admin/clients/${MISSING}/users`],
  ["delete", `/api/admin/clients/${MISSING}/users/${MISSING}`],
  ["post", `/api/admin/clients/${MISSING}/assign-plan`],
  ["post", `/api/admin/clients/${MISSING}/impersonate`],
  // Plans & billing
  ["post", "/api/admin/plans"],
  ["put", `/api/admin/plans/${MISSING}`],
  ["delete", `/api/admin/plans/${MISSING}`],
  ["post", `/api/admin/plans/${MISSING}/duplicate`],
  ["post", "/api/admin/plans/reorder"],
  ["post", "/api/admin/subscriptions"],
  ["post", `/api/admin/subscriptions/${MISSING}/cancel`],
  ["post", `/api/admin/payments/${MISSING}/refund`],
  ["put", "/api/admin/payment-gateways/stripe"],
  ["post", "/api/admin/coupons"],
  ["delete", `/api/admin/coupons/${MISSING}`],
  ["post", "/api/admin/tax-rates"],
  ["delete", `/api/admin/tax-rates/${MISSING}`],
  ["post", "/api/admin/currencies"],
  ["put", "/api/admin/currencies/USD"],
  // Content & configuration
  ["put", "/api/admin/settings"],
  ["post", "/api/admin/settings/vapid"],
  ["put", "/api/admin/landing-page"],
  ["post", "/api/admin/cms-pages"],
  ["delete", `/api/admin/cms-pages/${MISSING}`],
  ["put", "/api/admin/email-system/smtp"],
  ["post", "/api/admin/email-system/smtp/test"],
  ["post", "/api/admin/locales"],
  ["delete", "/api/admin/locales/zz"],
  ["post", "/api/admin/translations"],
  ["post", "/api/admin/translations/bulk"],
  ["put", "/api/admin/pusher"],
  ["post", "/api/admin/pusher/test"],
  ["post", "/api/admin/integrations"],
  ["put", `/api/admin/integrations/${MISSING}`],
  ["post", `/api/admin/integrations/${MISSING}/rotate`],
  // Support
  ["post", "/api/admin/support"],
  ["post", `/api/admin/support/${MISSING}/reply`],
  ["post", `/api/admin/support/${MISSING}/status`],
  // System
  ["post", "/api/admin/license/activate"],
  ["post", "/api/admin/license/deactivate"],
  ["post", "/api/admin/license/apply-update"],
  ["post", "/api/admin/queue/flush"],
  ["post", "/api/admin/queue/retry-all"],
  ["delete", `/api/admin/queue/${MISSING}`],
]

const READS = [
  "/api/admin/admins",
  "/api/admin/roles",
  "/api/admin/permissions",
  "/api/admin/clients",
  "/api/admin/clients/export",
  "/api/admin/plans",
  "/api/admin/subscriptions",
  "/api/admin/payments",
  "/api/admin/payment-gateways",
  "/api/admin/payment-gateways/stripe",
  "/api/admin/coupons",
  "/api/admin/tax-rates",
  "/api/admin/currencies",
  "/api/admin/settings",
  "/api/admin/landing-page",
  "/api/admin/cms-pages",
  "/api/admin/email-system/smtp",
  "/api/admin/email-system/templates",
  "/api/admin/locales",
  "/api/admin/pusher",
  "/api/admin/integrations",
  "/api/admin/integrations/audit-log",
  "/api/admin/support",
  "/api/admin/license",
  "/api/admin/queue",
  "/api/admin/audit-log",
  "/api/admin/cron/heartbeat",
  "/api/admin/ai",
]

describe("admin with a role that grants nothing", () => {
  for (const [method, path] of MUTATIONS) {
    it(`403 ${method.toUpperCase()} ${path}`, async () => {
      const res = await limited[method]<{ message?: string }>(path, method === "get" ? undefined : {})
      expect(res.status, res.text).toBe(403)
      expect(res.body.message).toMatch(/permission|demo mode/i)
    })
  }

  for (const path of READS) {
    it(`403 GET ${path}`, async () => {
      expect((await limited.get(path)).status, path).toBe(403)
    })
  }

  it("creates nothing while being refused", async () => {
    const name = uniq("rbac-plan")
    const res = await limited.post("/api/admin/plans", {
      name,
      slug: name,
      currency_code: "USD",
      monthly_price_cents: 100,
    })
    expect(res.status).toBe(403)
    expect(await db.plan.findFirst({ where: { name } })).toBeNull()

    const email = `${uniq("rbac-escalate")}@whatsmax.test`
    const esc = await limited.post("/api/admin/admins", {
      name: "Escalated",
      email,
      password: PASSWORD,
      password_confirmation: PASSWORD,
      role_ids: [],
    })
    expect(esc.status).toBe(403)
    expect(await db.adminUser.findUnique({ where: { email } })).toBeNull()
  })

  it("still reaches the login-only surfaces (dashboard search), as in Laravel", async () => {
    expect((await limited.get("/api/admin/search?q=zz")).status).toBe(200)
  })
})

describe("support-style admin (view_clients + view_subscriptions)", () => {
  it("may read what it was granted", async () => {
    expect((await support.get("/api/admin/clients")).status).toBe(200)
    expect((await support.get("/api/admin/subscriptions")).status).toBe(200)
  })

  it("may not write clients — create/update/delete are separate keys", async () => {
    expect((await support.post("/api/admin/clients", {})).status).toBe(403)
    expect((await support.put(`/api/admin/clients/${MISSING}`, {})).status).toBe(403)
    expect((await support.delete(`/api/admin/clients/${MISSING}`)).status).toBe(403)
    expect((await support.post("/api/admin/subscriptions", {})).status).toBe(403)
  })

  it("may not read areas it was not granted", async () => {
    for (const path of ["/api/admin/plans", "/api/admin/roles", "/api/admin/admins", "/api/admin/settings"]) {
      expect((await support.get(path)).status, path).toBe(403)
    }
  })
})

describe("admin deactivated mid-session", () => {
  it("loses API access immediately", async () => {
    expect((await inactive.get("/api/admin/clients")).status).toBe(401)
  })
})
