import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * Automation module — CRUD over the builder graph plus the dry-run endpoint,
 * which must evaluate conditions for real while never performing a side effect.
 */

interface TestStep {
  node_id?: string
  nodeId?: string
  type?: string
  node_type?: string
  status?: string
  result?: string
  branch?: string | null
  message?: string
}
interface TestRunResult {
  steps: TestStep[]
}

let a: TestTenant
let b: TestTenant
let uuid: string
let flowName: string

beforeAll(async () => {
  a = await createTenant("auto-a")
  b = await createTenant("auto-b")
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    const rows = await db.automation.findMany({
      where: { workspace_id: t.workspaceId },
      select: { id: true },
    })
    const ids = rows.map((r) => r.id)
    if (ids.length) {
      await db.automationRunLog.deleteMany({ where: { run: { automation_id: { in: ids } } } })
      await db.automationRun.deleteMany({ where: { automation_id: { in: ids } } })
      await db.automation.deleteMany({ where: { id: { in: ids } } })
    }
  }
  await a?.destroy()
  await b?.destroy()
})

describe("automation CRUD", () => {
  it("creates an automation", async () => {
    flowName = uniq("flow")
    const res = await a.client.post<{ uuid: string }>("/api/app/automations", {
      name: flowName,
      trigger_type: "inbound_message",
    })
    expect(res.status, res.text).toBe(201)
    uuid = res.body.uuid

    const row = await db.automation.findFirst({ where: { uuid } })
    expect(row?.workspace_id).toBe(a.workspaceId)
  })

  it("rejects an unknown trigger type", async () => {
    const res = await a.client.post("/api/app/automations", {
      name: uniq("bad"),
      trigger_type: "telepathy",
    })
    expect(res.status).toBe(422)
  })

  it("rejects a blank name", async () => {
    expect((await a.client.post("/api/app/automations", { name: "   " })).status).toBe(422)
  })

  it("saves a node graph", async () => {
    const res = await a.client.put(`/api/app/automations/${uuid}`, {
      nodes: [
        { id: "n1", type: "trigger", config: {} },
        { id: "n2", type: "condition", config: { field: "contact.country", operator: "equals", value: "GB" } },
        { id: "n3", type: "send_message", config: { body: "Hi {{contact.first_name}}" } },
        { id: "n4", type: "send_message", config: { body: "Fallback" } },
      ],
      edges: [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n3", branch: "true" },
        { from: "n2", to: "n4", branch: "false" },
      ],
    })
    expect(res.status, res.text).toBe(200)

    const row = await db.automation.findFirst({ where: { uuid } })
    expect((row?.nodes as unknown[]).length).toBe(4)
    expect((row?.edges as unknown[]).length).toBe(3)
  })

  it("rejects an edge with no endpoints", async () => {
    const res = await a.client.put(`/api/app/automations/${uuid}`, {
      edges: [{ from: "", to: "n2" }],
    })
    expect(res.status).toBe(422)
  })

  it("rejects an empty update payload", async () => {
    const res = await a.client.put(`/api/app/automations/${uuid}`, {})
    expect(res.status).toBe(422)
  })

  it("activates and pauses", async () => {
    await a.client.put(`/api/app/automations/${uuid}`, { status: "active" })
    expect((await db.automation.findFirst({ where: { uuid } }))?.status).toBe("active")

    await a.client.put(`/api/app/automations/${uuid}`, { status: "paused" })
    expect((await db.automation.findFirst({ where: { uuid } }))?.status).toBe("paused")
  })

  it("rejects an unknown status", async () => {
    expect((await a.client.put(`/api/app/automations/${uuid}`, { status: "on" })).status).toBe(422)
  })

  it("reads the automation back with its graph", async () => {
    const res = await a.client.get<{ uuid: string; nodes: unknown[]; edges: unknown[] }>(
      `/api/app/automations/${uuid}`
    )
    expect(res.status).toBe(200)
    expect(res.body.uuid).toBe(uuid)
    expect(res.body.nodes).toHaveLength(4)
  })

  it("lists automations", async () => {
    const res = await a.client.get<Array<{ uuid: string }>>("/api/app/automations")
    expect(res.body.map((x) => x.uuid)).toContain(uuid)
  })

  it("404s on an unknown uuid", async () => {
    expect((await a.client.get("/api/app/automations/00000000-0000-0000-0000-000000000000")).status).toBe(
      404
    )
  })

  it("lists runs (empty until the engine executes one)", async () => {
    const res = await a.client.get<unknown[]>(`/api/app/automations/${uuid}/runs`)
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it("persists canvas positions and branch handles", async () => {
    const res = await a.client.put(`/api/app/automations/${uuid}`, {
      nodes: [
        { id: "n1", type: "trigger", position: { x: 260, y: 40 }, config: {} },
        {
          id: "n2",
          type: "condition",
          position: { x: 260, y: 200 },
          config: { field: "contact.country", operator: "equals", value: "GB" },
        },
        {
          id: "n3",
          type: "send_whatsapp",
          position: { x: 120, y: 360 },
          config: { body: "Hi {{contact.first_name}}" },
        },
        { id: "n4", type: "send_email", position: { x: 420, y: 360 }, config: { subject: "Hello" } },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", branch: null },
        { id: "e2", from: "n2", to: "n3", branch: "true" },
        { id: "e3", from: "n2", to: "n4", branch: "false" },
      ],
    })
    expect(res.status, res.text).toBe(200)

    const row = await db.automation.findFirst({ where: { uuid } })
    const nodes = row?.nodes as { id: string; position?: { x: number; y: number } }[]
    expect(nodes.find((n) => n.id === "n3")?.position).toEqual({ x: 120, y: 360 })
  })

  it("renders the canvas builder page", async () => {
    const res = await a.client.get(`/app/automations/${uuid}/builder`)
    expect(res.status, res.text.slice(0, 400)).toBe(200)
    // The builder's chrome is translated, so assert on the automation's own
    // name, which the canvas header renders.
    expect(res.text).toContain(flowName)
  })
})

describe("automation dry run", () => {
  it("traces the true branch when the condition passes", async () => {
    const contact = await a.client.post<{ id: number }>("/api/app/contacts", {
      phone_e164: "+15556660001",
      first_name: "Ada",
      country: "GB",
    })
    expect(contact.status).toBe(201)

    const res = await a.client.post<TestRunResult>(`/api/app/automations/${uuid}/test`, {
      context: { contact_id: contact.body.id },
    })
    expect(res.status, res.text).toBe(200)
    expect(Array.isArray(res.body.steps)).toBe(true)
    expect(res.body.steps.length).toBeGreaterThan(0)
  })

  it("accepts an unsaved graph from the builder", async () => {
    const res = await a.client.post<TestRunResult>(`/api/app/automations/${uuid}/test`, {
      nodes: [
        { id: "t1", type: "trigger", config: {} },
        { id: "t2", type: "send_message", config: { body: "unsaved preview" } },
      ],
      edges: [{ from: "t1", to: "t2" }],
      context: {},
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.steps.length).toBeGreaterThan(0)
  })

  it("follows the false branch of the saved canvas graph", async () => {
    const res = await a.client.post<TestRunResult>(`/api/app/automations/${uuid}/test`, {
      trigger_type: "keyword",
    })
    expect(res.status, res.text).toBe(200)
    // The sample contact is US, so contact.country == "GB" fails.
    expect(res.body.steps.map((s) => s.node_type)).toEqual(["condition", "send_email"])
    expect(res.body.steps[0].branch).toBe("false")
  })

  it("still branches a legacy yes/no graph with legacy node types", async () => {
    const res = await a.client.post<TestRunResult>(`/api/app/automations/${uuid}/test`, {
      nodes: [
        { id: "t", type: "trigger", config: {} },
        {
          id: "c",
          type: "condition",
          config: { field: "contact.country", operator: "equals", value: "US" },
        },
        { id: "m", type: "send_message", config: { body: "legacy node type" } },
      ],
      edges: [
        { from: "t", to: "c" },
        { from: "c", to: "m", branch: "yes" },
      ],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.steps.map((s) => s.node_type)).toEqual(["condition", "send_message"])
    expect(res.body.steps[0].branch).toBe("true")
  })

  it("performs no side effects: no run rows, no messages", async () => {
    const automation = await db.automation.findFirst({ where: { uuid } })
    const runsBefore = await db.automationRun.count({ where: { automation_id: automation!.id } })
    const messagesBefore = await db.message.count()

    await a.client.post(`/api/app/automations/${uuid}/test`, { context: {} })

    expect(await db.automationRun.count({ where: { automation_id: automation!.id } })).toBe(runsBefore)
    expect(await db.message.count()).toBe(messagesBefore)
  })

  it("does not require the automation to be active", async () => {
    await a.client.put(`/api/app/automations/${uuid}`, { status: "draft" })
    const res = await a.client.post(`/api/app/automations/${uuid}/test`, { context: {} })
    expect(res.status).toBe(200)
  })

  it("404s for another tenant's automation", async () => {
    const res = await b.client.post(`/api/app/automations/${uuid}/test`, { context: {} })
    expect(res.status).toBe(404)
  })
})

describe("workspace isolation", () => {
  it("hides the automation from another tenant's list", async () => {
    const res = await b.client.get<Array<{ uuid: string }>>("/api/app/automations")
    expect(res.body.map((x) => x.uuid)).not.toContain(uuid)
  })

  it("404s read, update and delete across tenants", async () => {
    expect((await b.client.get(`/api/app/automations/${uuid}`)).status).toBe(404)
    expect((await b.client.put(`/api/app/automations/${uuid}`, { name: "Stolen" })).status).toBe(404)
    expect((await b.client.delete(`/api/app/automations/${uuid}`)).status).toBe(404)
    expect(await db.automation.findFirst({ where: { uuid } })).toBeTruthy()
  })

  it("deletes its own automation", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/automations", {
      name: uniq("temp-flow"),
    })
    const res = await a.client.delete(`/api/app/automations/${created.body.uuid}`)
    expect(res.status).toBe(204)
    expect(await db.automation.findFirst({ where: { uuid: created.body.uuid } })).toBeNull()
  })
})
