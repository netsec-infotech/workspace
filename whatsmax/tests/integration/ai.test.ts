import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient, Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"
import { mintToken } from "@/lib/bearer"

/**
 * AI module — provider configs, chatbots, knowledge bases and their documents
 * (JSON + multipart upload, delete/re-index by uuid), the chatbot playground,
 * the v1 surface, tenant isolation and the admin dashboard permission gate.
 *
 * No queue worker runs during tests, so documents park in `pending` after
 * creation/re-index; no LLM provider is configured for the test tenants, so
 * the playground degrades to the bot's fallback reply.
 */

interface Doc {
  id: number
  uuid: string
  source_type: string
  source_ref: string | null
  title: string | null
  status: string
}

let a: TestTenant
let b: TestTenant
let kbUuid: string
let kbId: number
const adminIds: number[] = []
const roleIds: number[] = []

async function makeAdmin(label: string, permissionKeys: string[]) {
  const email = `${uniq(label)}@whatsmax.test`
  const password = "Str0ng-Passw0rd"
  const admin = await db.adminUser.create({
    data: { name: label, email, password: await bcrypt.hash(password, 10), status: "ACTIVE" },
  })
  const role = await db.role.create({
    data: { key: uniq("AI").toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 40), name: `${label} role` },
  })
  adminIds.push(admin.id)
  roleIds.push(role.id)
  await db.adminRole.create({ data: { admin_user_id: admin.id, role_id: role.id } })
  const perms = await db.permission.findMany({ where: { key: { in: permissionKeys } } })
  if (perms.length) {
    await db.rolePermission.createMany({
      data: perms.map((p) => ({ role_id: role.id, permission_id: p.id })),
    })
  }
  const client = new Client()
  await client.login("admin", email, password)
  return client
}

async function postMultipart(client: Client, path: string, form: FormData) {
  const res = await client.raw(path, { method: "POST", body: form })
  const text = await res.text()
  let body: unknown = text
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    /* non-JSON */
  }
  return { status: res.status, body: body as Record<string, unknown> & Doc, text }
}

beforeAll(async () => {
  a = await createTenant("ai-a")
  b = await createTenant("ai-b")
  const kb = await a.client.post<{ id: number; uuid: string }>("/api/app/ai/knowledge-bases", {
    name: uniq("kb"),
  })
  expect(kb.status, kb.text).toBe(201)
  kbUuid = kb.body.uuid
  kbId = kb.body.id
}, 90_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    const kbs = await db.aiKnowledgeBase.findMany({
      where: { workspace_id: t.workspaceId },
      select: { uuid: true },
    })
    // Through the API so stored uploads are cleaned up with the rows.
    for (const kb of kbs) await t.client.delete(`/api/app/ai/knowledge-bases/${kb.uuid}`)
    await db.aiKnowledgeBase.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.aiChatbot.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.aiProviderConfig.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.personalAccessToken.deleteMany({ where: { tokenable_id: t.userId } })
  }
  await db.adminRole.deleteMany({ where: { admin_user_id: { in: adminIds } } })
  await db.rolePermission.deleteMany({ where: { role_id: { in: roleIds } } })
  await db.role.deleteMany({ where: { id: { in: roleIds } } })
  await db.adminUser.deleteMany({ where: { id: { in: adminIds } } })
  await a?.destroy()
  await b?.destroy()
})

describe("providers", () => {
  it("lists all three providers, none configured", async () => {
    const res = await a.client.get<{ data: { provider: string; configured: boolean }[] }>(
      "/api/app/ai/providers"
    )
    expect(res.status).toBe(200)
    expect(res.body.data.map((p) => p.provider).sort()).toEqual(["anthropic", "gemini", "openai"])
    expect(res.body.data.every((p) => p.configured === false)).toBe(true)
  })

  it("saves model + enabled without a key (firstOrNew), then stores a key without echoing it", async () => {
    const noKey = await a.client.post<{ configured: boolean; default_model_chat: string }>(
      "/api/app/ai/providers",
      { provider: "anthropic", default_model_chat: "claude-3-haiku-20240307", enabled: false }
    )
    expect(noKey.status, noKey.text).toBe(201)
    expect(noKey.body.configured).toBe(false)
    expect(noKey.body.default_model_chat).toBe("claude-3-haiku-20240307")

    const withKey = await a.client.post<{ configured: boolean; enabled: boolean }>(
      "/api/app/ai/providers",
      { provider: "anthropic", api_key: "sk-ant-test-key", enabled: true }
    )
    expect(withKey.status, withKey.text).toBe(200)
    expect(withKey.body.configured).toBe(true)
    expect(withKey.text).not.toContain("sk-ant-test-key")

    // A masked key keeps the stored one.
    const masked = await a.client.post<{ configured: boolean }>("/api/app/ai/providers", {
      provider: "anthropic",
      api_key: "••••••••",
    })
    expect(masked.body.configured).toBe(true)

    const row = await db.aiProviderConfig.findFirst({
      where: { workspace_id: a.workspaceId, provider: "anthropic" },
    })
    expect(row?.credentials).toBeTruthy()
    expect(row?.credentials).not.toContain("sk-ant-test-key")
  })

  it("keeps provider configs per workspace", async () => {
    const res = await b.client.get<{ data: { configured: boolean }[] }>("/api/app/ai/providers")
    expect(res.body.data.every((p) => p.configured === false)).toBe(true)
  })
})

describe("knowledge bases", () => {
  it("lists the KB with a document count and shows it by uuid", async () => {
    const list = await a.client.get<{ data: { uuid: string; documents_count: number }[] }>(
      "/api/app/ai/knowledge-bases"
    )
    expect(list.status).toBe(200)
    expect(list.body.data.find((k) => k.uuid === kbUuid)?.documents_count).toBe(0)

    const show = await a.client.get<{ uuid: string; documents: unknown[] }>(
      `/api/app/ai/knowledge-bases/${kbUuid}`
    )
    expect(show.status).toBe(200)
    expect(show.body.documents).toEqual([])
  })

  it("is invisible to another tenant", async () => {
    expect((await b.client.get(`/api/app/ai/knowledge-bases/${kbUuid}`)).status).toBe(404)
    expect((await b.client.delete(`/api/app/ai/knowledge-bases/${kbUuid}`)).status).toBe(404)
    expect(
      (await b.client.post(`/api/app/ai/knowledge-bases/${kbUuid}/documents`, {
        source_type: "text",
        text: "leak",
      })).status
    ).toBe(404)
  })

  it("validates the name", async () => {
    expect((await a.client.post("/api/app/ai/knowledge-bases", { name: "" })).status).toBe(422)
  })
})

describe("documents", () => {
  let textDoc: Doc
  let faqDoc: Doc
  let fileDoc: Doc

  it("stores a short text body in source_ref and queues indexing", async () => {
    const res = await a.client.post<Doc>(`/api/app/ai/knowledge-bases/${kbUuid}/documents`, {
      source_type: "text",
      title: "Hours",
      text: "We are open 9am to 6pm, Monday to Saturday.",
    })
    expect(res.status, res.text).toBe(201)
    textDoc = res.body
    expect(textDoc.uuid).toMatch(/^[0-9a-f-]{36}$/)
    expect(textDoc.status).toBe("pending")
    expect(textDoc.source_ref).toBe("We are open 9am to 6pm, Monday to Saturday.")
  })

  it("persists a long text body outside source_ref so re-indexing is lossless", async () => {
    const long = "word ".repeat(300).trim()
    const res = await a.client.post<Doc>(`/api/app/ai/knowledge-bases/${kbUuid}/documents`, {
      source_type: "text",
      text: long,
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.source_ref).toMatch(/^@stored:.*kb-docs\//)
    expect((res.body.source_ref ?? "").length).toBeLessThanOrEqual(512)
  })

  it("stores FAQ pairs as JSON in source_ref (Laravel shape)", async () => {
    const res = await a.client.post<Doc>(`/api/app/ai/knowledge-bases/${kbUuid}/documents`, {
      source_type: "faq",
      faq: [
        { question: "Do you validate parking?", answer: "Yes, for two hours." },
        { question: "", answer: "" },
      ],
    })
    expect(res.status, res.text).toBe(201)
    faqDoc = res.body
    expect(faqDoc.title).toBe("FAQ")
    expect(JSON.parse(faqDoc.source_ref ?? "[]")).toEqual([
      { question: "Do you validate parking?", answer: "Yes, for two hours." },
    ])
  })

  it("rejects empty bodies, non-http URLs and file documents without an upload", async () => {
    const base = `/api/app/ai/knowledge-bases/${kbUuid}/documents`
    expect((await a.client.post(base, { source_type: "text", text: "   " })).status).toBe(422)
    expect((await a.client.post(base, { source_type: "faq", faq: [] })).status).toBe(422)
    expect((await a.client.post(base, { source_type: "url", source_ref: "ftp://x" })).status).toBe(422)
    // A caller-supplied storage key must never be indexed as a "file".
    const spoof = await a.client.post<{ errors?: { file?: string[] } }>(base, {
      source_type: "file",
      source_ref: "uploads/media/1/secret.pdf",
    })
    expect(spoof.status).toBe(422)
    expect(spoof.body.errors?.file?.[0]).toMatch(/file is required/i)
  })

  it("accepts a multipart file upload and stores it under kb-docs", async () => {
    const form = new FormData()
    form.append("source_type", "file")
    form.append("file", new Blob(["Gold membership costs $79 per month."], { type: "text/plain" }), "pricing.txt")
    const res = await postMultipart(a.client, `/api/app/ai/knowledge-bases/${kbUuid}/documents`, form)
    expect(res.status, res.text).toBe(201)
    fileDoc = res.body
    expect(fileDoc.source_type).toBe("file")
    expect(fileDoc.title).toBe("pricing.txt")
    expect(fileDoc.source_ref).toMatch(/kb-docs\/[0-9a-f-]{36}\.txt$/)
  })

  it("rejects disallowed extensions and mismatched content", async () => {
    const base = `/api/app/ai/knowledge-bases/${kbUuid}/documents`
    const exe = new FormData()
    exe.append("source_type", "file")
    exe.append("file", new Blob(["MZ"], { type: "application/octet-stream" }), "virus.exe")
    const r1 = await postMultipart(a.client, base, exe)
    expect(r1.status).toBe(422)
    expect(r1.text).toMatch(/type/i)

    const fakePdf = new FormData()
    fakePdf.append("source_type", "file")
    fakePdf.append("file", new Blob(["<html>not a pdf</html>"], { type: "application/pdf" }), "x.pdf")
    const r2 = await postMultipart(a.client, base, fakePdf)
    expect(r2.status).toBe(422)
    expect(r2.text).toMatch(/does not look like/i)
  })

  it("re-indexes by uuid (Laravel route key) and by numeric id", async () => {
    await db.aiKbDocument.update({ where: { id: textDoc.id }, data: { status: "indexed" } })
    const byUuid = await a.client.post<{ status: string }>(
      `/api/app/ai/knowledge-bases/${kbUuid}/documents/${textDoc.uuid}/reindex`
    )
    expect(byUuid.status, byUuid.text).toBe(200)
    expect(byUuid.body.status).toBe("pending")

    const byId = await a.client.post(
      `/api/app/ai/knowledge-bases/${kbUuid}/documents/${faqDoc.id}/reindex`
    )
    expect(byId.status, byId.text).toBe(200)

    expect(
      (await a.client.post(`/api/app/ai/knowledge-bases/${kbUuid}/documents/nope/reindex`)).status
    ).toBe(404)
  })

  it("is not deletable or re-indexable from another tenant", async () => {
    const path = `/api/app/ai/knowledge-bases/${kbUuid}/documents/${textDoc.uuid}`
    expect((await b.client.delete(path)).status).toBe(404)
    expect((await b.client.post(`${path}/reindex`)).status).toBe(404)
    expect(await db.aiKbDocument.findUnique({ where: { id: textDoc.id } })).not.toBeNull()
  })

  it("deletes by uuid, removing chunks and the stored upload", async () => {
    await db.aiKbChunk.create({
      data: { kb_id: kbId, document_id: fileDoc.id, ord: 0, content: "Gold membership", tokens: 4 },
    })
    const res = await a.client.delete(`/api/app/ai/knowledge-bases/${kbUuid}/documents/${fileDoc.uuid}`)
    expect(res.status, res.text).toBe(204)
    expect(await db.aiKbDocument.findUnique({ where: { id: fileDoc.id } })).toBeNull()
    expect(await db.aiKbChunk.count({ where: { document_id: fileDoc.id } })).toBe(0)

    // Second delete → 404, not 500.
    expect(
      (await a.client.delete(`/api/app/ai/knowledge-bases/${kbUuid}/documents/${fileDoc.uuid}`)).status
    ).toBe(404)
  })

  it("deletes by numeric id too", async () => {
    const res = await a.client.delete(`/api/app/ai/knowledge-bases/${kbUuid}/documents/${faqDoc.id}`)
    expect(res.status).toBe(204)
  })
})

describe("chatbots + playground", () => {
  let bot: { id: number; uuid: string; enabled: boolean }

  it("creates, updates (with KB ownership check) and lists chatbots", async () => {
    const created = await a.client.post<typeof bot>("/api/app/ai/chatbots", { name: uniq("bot") })
    expect(created.status, created.text).toBe(201)
    bot = created.body

    const foreignKb = await b.client.post<{ id: number }>("/api/app/ai/knowledge-bases", {
      name: uniq("kb-b"),
    })
    const bad = await a.client.put(`/api/app/ai/chatbots/${bot.uuid}`, {
      name: "Aria",
      ai_kb_id: foreignKb.body.id,
    })
    expect(bad.status).toBe(422)

    const good = await a.client.put<{ ai_kb_id: number; fallback_reply: string }>(
      `/api/app/ai/chatbots/${bot.uuid}`,
      { name: "Aria", ai_kb_id: kbId, fallback_reply: "Let me get a human.", enabled: false }
    )
    expect(good.status, good.text).toBe(200)
    expect(good.body.ai_kb_id).toBe(kbId)

    const list = await a.client.get<{ data: { uuid: string }[] }>("/api/app/ai/chatbots")
    expect(list.body.data.some((c) => c.uuid === bot.uuid)).toBe(true)
    expect((await b.client.get(`/api/app/ai/chatbots/${bot.uuid}`)).status).toBe(404)
  })

  it("playground on a disabled bot returns the fallback reply without an AI run", async () => {
    const before = await db.aiRun.count({ where: { chatbot_id: bot.id } })
    const res = await a.client.post<{ reply: string; tokens_used: number }>(
      `/api/app/ai/chatbots/${bot.uuid}/playground`,
      { message: "Hi", history: [{ role: "user", content: "earlier" }] }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.reply).toBe("Let me get a human.")
    expect(res.body.tokens_used).toBe(0)
    expect(await db.aiRun.count({ where: { chatbot_id: bot.id } })).toBe(before)
  })

  it("playground validates the message and is tenant-scoped", async () => {
    expect(
      (await a.client.post(`/api/app/ai/chatbots/${bot.uuid}/playground`, { message: "" })).status
    ).toBe(422)
    expect(
      (await b.client.post(`/api/app/ai/chatbots/${bot.uuid}/playground`, { message: "Hi" })).status
    ).toBe(404)
  })

  it("playground on an enabled bot always answers (fallback when no provider)", async () => {
    await a.client.put(`/api/app/ai/chatbots/${bot.uuid}`, {
      name: "Aria",
      fallback_reply: "Let me get a human.",
      enabled: true,
    })
    const res = await a.client.post<{ reply: string }>(
      `/api/app/ai/chatbots/${bot.uuid}/playground`,
      { message: "What are your opening hours?" }
    )
    expect(res.status, res.text).toBe(200)
    expect(typeof res.body.reply).toBe("string")
    expect(res.body.reply.length).toBeGreaterThan(0)
  })

  it("deletes the chatbot", async () => {
    expect((await b.client.delete(`/api/app/ai/chatbots/${bot.uuid}`)).status).toBe(404)
    expect((await a.client.delete(`/api/app/ai/chatbots/${bot.uuid}`)).status).toBe(204)
  })
})

describe("/api/v1/ai", () => {
  let api: BearerClient
  let v1KbId: number

  beforeAll(async () => {
    api = new BearerClient((await mintToken(a.userId, "ai", ["*"])).plainTextToken)
  })

  it("creates a KB and adds JSON + multipart documents", async () => {
    const kb = await api.post<{ id: number }>("/api/v1/ai/knowledge-bases", { name: uniq("v1kb") })
    expect(kb.status, kb.text).toBe(201)
    v1KbId = kb.body.id

    const text = await api.post<Doc>(`/api/v1/ai/knowledge-bases/${v1KbId}/documents`, {
      source_type: "text",
      source_ref: "Open 9-6.",
      title: "Hours",
    })
    expect(text.status, text.text).toBe(201)
    expect(text.body.status).toBe("pending")

    const missing = await api.post(`/api/v1/ai/knowledge-bases/${v1KbId}/documents`, {
      source_type: "url",
    })
    expect(missing.status).toBe(422)

    const spoof = await api.post(`/api/v1/ai/knowledge-bases/${v1KbId}/documents`, {
      source_type: "file",
      source_ref: "uploads/media/1/secret.pdf",
    })
    expect(spoof.status).toBe(422)

    const form = new FormData()
    form.append("source_type", "file")
    form.append("file", new Blob(["# Menu\nSwedish massage $95"], { type: "text/markdown" }), "menu.md")
    const upload = await api.request<Doc>(`/api/v1/ai/knowledge-bases/${v1KbId}/documents`, {
      method: "POST",
      body: form,
    })
    expect(upload.status, upload.text).toBe(201)
    expect(upload.body.title).toBe("menu.md")
    expect(upload.body.source_ref).toMatch(/kb-docs\/.*\.md$/)

    const del = await api.request(
      `/api/v1/ai/knowledge-bases/${v1KbId}/documents/${upload.body.id}`,
      { method: "DELETE" }
    )
    expect(del.status, del.text).toBe(200)

    const show = await api.get<{ documents: Doc[] }>(`/api/v1/ai/knowledge-bases/${v1KbId}`)
    expect(show.body.documents.map((d) => d.title)).toEqual(["Hours"])
  })

  it("is tenant-scoped", async () => {
    const other = new BearerClient((await mintToken(b.userId, "ai-b", ["*"])).plainTextToken)
    expect((await other.get(`/api/v1/ai/knowledge-bases/${v1KbId}`)).status).toBe(404)
  })
})

describe("GET /api/admin/ai", () => {
  it("requires view_settings and returns the dashboard shape", async () => {
    const denied = await makeAdmin("ai-admin-none", ["view_clients"])
    expect((await denied.get("/api/admin/ai")).status).toBe(403)

    const allowed = await makeAdmin("ai-admin", ["view_settings"])
    const res = await allowed.get<{
      qdrant: { configured: boolean; healthy: boolean }
      daily_usage_14d: { date: string; tokens: number; runs: number }[]
      top_models_30d: unknown[]
      document_stats: Record<string, number>
      provider_stats: Record<string, number>
      usage_30d: { total_runs: number; error_runs: number }
    }>("/api/admin/ai")
    expect(res.status, res.text).toBe(200)
    expect(typeof res.body.qdrant.configured).toBe("boolean")
    expect(res.body.daily_usage_14d).toHaveLength(14)
    expect(Array.isArray(res.body.top_models_30d)).toBe(true)
    expect(typeof res.body.usage_30d.total_runs).toBe("number")
    expect(res.body.provider_stats.anthropic ?? 0).toBeGreaterThanOrEqual(1)
  }, 60_000)
})
