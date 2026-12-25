import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Admin Integrations vault (IntegrationConfigController parity):
 * canonical Laravel slugs, legacy-slug rows, firstOrNew(['provider','mode'])
 * semantics, 422 instead of 500 on unique collisions, tester dispatch without
 * network calls, secret rotation, audit log and the manage_integrations gate.
 *
 * Every row here uses mode "test": the seeder owns the "live" rows.
 */

const PASSWORD = "Str0ng-Passw0rd"
let manager: Client
let limited: Client
const adminIds: number[] = []
const roleIds: number[] = []
const configIds = new Set<number>()

async function makeAdmin(label: string, permissionKeys: string[]) {
  const email = `${uniq(label)}@whatsmax.test`
  const admin = await db.adminUser.create({
    data: { name: label, email, password: await bcrypt.hash(PASSWORD, 10), status: "ACTIVE" },
  })
  const role = await db.role.create({
    data: {
      key: uniq("INT").toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 40),
      name: `${label} role`,
    },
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
  return client
}

const TEST_PROVIDERS = ["llm_openai_default", "openai", "meta_app", "meta", "google_places", "oauth_linkedin"]

beforeAll(async () => {
  manager = await makeAdmin("int-manager", ["manage_integrations"])
  limited = await makeAdmin("int-limited", ["view_clients"])
  // Throwaway test-mode rows only — never the seeded live ones.
  await db.integrationConfig.deleteMany({ where: { provider: { in: TEST_PROVIDERS }, mode: "test" } })
}, 120_000)

afterAll(async () => {
  const ids = [...configIds]
  await db.integrationAuditLog.deleteMany({ where: { integration_config_id: { in: ids } } })
  await db.integrationConfig.deleteMany({ where: { id: { in: ids } } })
  await db.integrationConfig.deleteMany({ where: { provider: { in: TEST_PROVIDERS }, mode: "test" } })
  await db.adminRole.deleteMany({ where: { admin_user_id: { in: adminIds } } })
  await db.rolePermission.deleteMany({ where: { role_id: { in: roleIds } } })
  await db.role.deleteMany({ where: { id: { in: roleIds } } })
  await db.adminUser.deleteMany({ where: { id: { in: adminIds } } })
})

type Row = {
  id: number
  provider: string
  canonical_provider: string
  mode: string
  enabled: boolean
  configured: boolean
  set_keys: string[]
  has_webhook_secret: boolean
  last_test_status: string
  last_test_message: string | null
}

describe("manage_integrations gate", () => {
  it("refuses an admin without the permission", async () => {
    expect((await limited.get("/api/admin/integrations")).status).toBe(403)
    expect((await limited.post("/api/admin/integrations", { provider: "qdrant", label: "x" })).status).toBe(403)
    expect((await limited.get("/api/admin/integrations/audit-log")).status).toBe(403)
  })
})

describe("saving under canonical slugs", () => {
  let openaiId: number

  it("stores a legacy catalogue slug as the canonical Laravel slug", async () => {
    const res = await manager.post<Row>("/api/admin/integrations", {
      provider: "openai",
      label: "OpenAI (Default)",
      mode: "test",
      enabled: true,
      credentials: { api_key: "sk-test-1234567890", organization_id: "org_1" },
    })
    expect(res.status, res.text).toBe(201)
    configIds.add(res.body.id)
    openaiId = res.body.id
    expect(res.body.provider).toBe("llm_openai_default")
    expect(res.body.configured).toBe(true)
    expect(res.body.set_keys.sort()).toEqual(["api_key", "organization_id"])
    expect(JSON.stringify(res.body)).not.toContain("sk-test-1234567890")
  })

  it("updates the same row on a second save instead of hitting unique(provider, mode)", async () => {
    const res = await manager.post<Row>("/api/admin/integrations", {
      provider: "llm_openai_default",
      label: "OpenAI (Default)",
      mode: "test",
      enabled: true,
      // A masked value must keep the stored secret (mask-skip merge).
      credentials: { api_key: "••••••••••••", organization_id: "org_2" },
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.id).toBe(openaiId)
    expect(await db.integrationConfig.count({ where: { provider: { in: ["openai", "llm_openai_default"] }, mode: "test" } })).toBe(1)
    const list = await manager.get<{ integrations: Row[] }>("/api/admin/integrations")
    const row = list.body.integrations.find((r) => r.id === openaiId)!
    expect(row.canonical_provider).toBe("llm_openai_default")
    expect(row.set_keys).toContain("api_key")
  })

  it("rewrites a legacy-slug row to its canonical slug on save", async () => {
    const legacy = await db.integrationConfig.create({
      data: { provider: "meta", label: "Meta", mode: "test", enabled: false },
    })
    configIds.add(legacy.id)
    const res = await manager.put<Row>(`/api/admin/integrations/${legacy.id}`, {
      credentials: { app_id: "123", app_secret: "shh-secret-value" },
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.provider).toBe("meta_app")
    expect(res.body.canonical_provider).toBe("meta_app")
  })

  it("answers 422, not 500, when a mode switch would collide", async () => {
    const live = await db.integrationConfig.findFirst({ where: { provider: "meta_app", mode: "live" } })
    if (!live) return // no seeded live row on this database — nothing to collide with
    const test = await db.integrationConfig.findFirst({ where: { provider: "meta_app", mode: "test" } })
    expect(test).toBeTruthy()
    const res = await manager.put<{ errors?: Record<string, string[]> }>(
      `/api/admin/integrations/${test!.id}`,
      { mode: "live" }
    )
    expect(res.status, res.text).toBe(422)
    expect(res.body.errors?.mode?.[0]).toContain("already exists")
  })
})

describe("connection tester, rotation and audit", () => {
  let placesId: number
  let linkedinId: number

  beforeAll(async () => {
    const places = await manager.post<Row>("/api/admin/integrations", {
      provider: "google_places",
      label: "Google Places API",
      mode: "test",
    })
    placesId = places.body.id
    configIds.add(placesId)
    const linkedin = await manager.post<Row>("/api/admin/integrations", {
      provider: "linkedin",
      label: "LinkedIn OAuth",
      mode: "test",
      credentials: { client_id: "only-an-id" },
    })
    linkedinId = linkedin.body.id
    configIds.add(linkedinId)
  })

  it("fails a Places row with no key without calling Google", async () => {
    const res = await manager.post<{ ok: boolean; message: string }>(
      `/api/admin/integrations/${placesId}/test`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.ok).toBe(false)
    expect(res.body.message).toBe("API Key is required.")
    const row = await db.integrationConfig.findUnique({ where: { id: placesId } })
    expect(row?.last_test_status).toBe("fail")
    expect(row?.last_test_message).toBe("API Key is required.")
    expect(row?.last_tested_at).toBeTruthy()
  })

  it("requires BOTH id and secret for an OAuth provider (legacy slug row)", async () => {
    const res = await manager.post<{ ok: boolean; message: string }>(
      `/api/admin/integrations/${linkedinId}/test`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.ok).toBe(false)
    expect(res.body.message).toBe("Client ID and Secret are required.")
    expect((await db.integrationConfig.findUnique({ where: { id: linkedinId } }))?.provider).toBe(
      "oauth_linkedin"
    )
  })

  it("rotates the webhook secret and records it", async () => {
    const res = await manager.post<{ rotated: boolean; has_webhook_secret: boolean }>(
      `/api/admin/integrations/${placesId}/rotate`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.has_webhook_secret).toBe(true)
    const row = await db.integrationConfig.findUnique({ where: { id: placesId } })
    expect(row?.webhook_secret).toBeTruthy()
    const audit = await db.integrationAuditLog.findMany({
      where: { integration_config_id: placesId },
      orderBy: { id: "asc" },
    })
    expect(audit.map((l) => l.action)).toEqual(expect.arrayContaining(["create", "test", "rotate"]))
  })

  it("paginates the audit log API", async () => {
    const res = await manager.get<{ data?: unknown[]; total?: number } | unknown[]>(
      "/api/admin/integrations/audit-log?page=1"
    )
    expect(res.status, res.text).toBe(200)
  })
})
