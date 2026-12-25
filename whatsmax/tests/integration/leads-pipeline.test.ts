import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db } from "../helpers/db"

/**
 * Leads pipeline + push-to-contacts over HTTP (LeadPipelineController and
 * LeadController@pushToContacts parity).
 *
 * The rescore / scoring routes enqueue a BullMQ job, so the app's Redis must be
 * reachable — same requirement as running the app itself.
 */

let a: TestTenant
let b: TestTenant

beforeAll(async () => {
  a = await createTenant("leads-a")
  b = await createTenant("leads-b")
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.leadActivity.deleteMany({ where: { lead: { workspace_id: t.workspaceId } } })
    await db.lead.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.leadScrapeJob.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.leadPipelineStage.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.leadScoringConfig.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("pipeline stages", () => {
  let stageId: number
  let firstStageId: number

  it("seeds the default board on first read and parses ?due=0 as false", async () => {
    const res = await a.client.get<{
      stages: Array<{ id: number; name: string }>
      filters: { due?: boolean }
    }>("/api/app/leads/pipeline?due=0")
    expect(res.status, res.text).toBe(200)
    expect(res.body.stages.length).toBeGreaterThan(0)
    expect(res.body.filters.due).toBe(false)
    firstStageId = res.body.stages[0].id
  })

  it("creates, updates and lists a stage", async () => {
    const created = await a.client.post<{ id: number; name: string }>(
      "/api/app/leads/pipeline/stages",
      { name: "Negotiation", color: "violet" }
    )
    expect(created.status, created.text).toBe(201)
    stageId = created.body.id

    const updated = await a.client.put<{ id: number; name: string; is_won: boolean }>(
      `/api/app/leads/pipeline/stages/${stageId}`,
      { name: "Closing", color: "emerald", is_won: true }
    )
    expect(updated.status, updated.text).toBe(200)
    expect(updated.body.name).toBe("Closing")
    expect(updated.body.is_won).toBe(true)
  })

  it("rejects another tenant touching the stage", async () => {
    const res = await b.client.put(`/api/app/leads/pipeline/stages/${stageId}`, {
      name: "Stolen",
      color: "blue",
    })
    expect([403, 404]).toContain(res.status)
  })

  it("moves a lead between stages and logs an activity", async () => {
    const lead = await db.lead.create({
      data: {
        workspace_id: a.workspaceId,
        name: "Move Me Ltd",
        phone: "+15550002222",
        stage_id: firstStageId,
        board_position: 0,
      },
    })
    const move = await a.client.put<{ id: number; stage_id: number }>(
      `/api/app/leads/pipeline/${lead.id}/move`,
      { stage_id: stageId, position: 0 }
    )
    expect(move.status, move.text).toBe(200)
    expect(move.body.stage_id).toBe(stageId)

    const act = await a.client.post<{ id: number; type: string }>(
      `/api/app/leads/pipeline/${lead.id}/activities`,
      { type: "call", body: "Spoke to the owner", outcome: "answered" }
    )
    expect(act.status, act.text).toBe(201)
    expect(act.body.type).toBe("call")

    const foreign = await b.client.put(`/api/app/leads/pipeline/${lead.id}/move`, {
      stage_id: stageId,
      position: 0,
    })
    expect([403, 404]).toContain(foreign.status)
  })

  it("deletes a stage and names the fallback its leads moved to", async () => {
    const res = await a.client.delete<{ message: string; fallback: { id: number; name: string } }>(
      `/api/app/leads/pipeline/stages/${stageId}`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.fallback.id).toBe(firstStageId)
    expect(res.body.message).toContain(res.body.fallback.name)
    const moved = await db.lead.findFirst({
      where: { workspace_id: a.workspaceId, name: "Move Me Ltd" },
    })
    expect(moved?.stage_id).toBe(firstStageId)
  })
})

describe("scoring + rescore (queued, deduplicated)", () => {
  it("queues a workspace rescore without a 500", async () => {
    const first = await a.client.post<{ message: string }>("/api/app/leads/pipeline/rescore")
    expect(first.status, first.text).toBe(200)
    // The second call must not fail either — the dedup id must not be a stale jobId.
    const second = await a.client.post("/api/app/leads/pipeline/rescore")
    expect(second.status, second.text).toBe(200)
  })

  it("saves scoring settings and queues the rescore", async () => {
    const res = await a.client.put<{ message: string }>("/api/app/leads/pipeline/scoring", {
      weights: { has_phone: 40, rating: 20, review_volume: 20, has_website: 20 },
      thresholds: { hot: 70, warm: 40 },
    })
    expect(res.status, res.text).toBe(200)
    const row = await db.leadScoringConfig.findUnique({ where: { workspace_id: a.workspaceId } })
    expect((row?.weights as Record<string, number>)?.has_phone).toBe(40)
  })

  it("rejects all-zero weights", async () => {
    const res = await a.client.put("/api/app/leads/pipeline/scoring", {
      weights: { has_phone: 0, rating: 0, review_volume: 0, has_website: 0 },
      thresholds: { hot: 70, warm: 40 },
    })
    expect(res.status).toBe(422)
  })
})

describe("push to contacts (Contact::firstOrCreate)", () => {
  let leadId: number
  let contactId: number

  it("leaves an existing contact's own data untouched and only links lead_id", async () => {
    const contact = await db.contact.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: a.workspaceId,
        phone_e164: "+15550003333",
        first_name: "Existing",
        last_name: "Person",
        email: "keep@example.test",
        source: "manual",
      },
    })
    contactId = contact.id
    const lead = await db.lead.create({
      data: { workspace_id: a.workspaceId, name: "Business Name Co", phone: "+1 555-000-3333" },
    })
    leadId = lead.id

    const res = await a.client.post<{ pushed: number; skipped: number; already_pushed: number }>(
      "/api/app/leads/push",
      { ids: [leadId] }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.pushed).toBe(1)

    const after = await db.contact.findUnique({ where: { id: contactId } })
    expect(after?.first_name).toBe("Existing")
    expect(after?.last_name).toBe("Person")
    expect(after?.email).toBe("keep@example.test")
    expect(after?.source).toBe("manual")
    expect(after?.lead_id).toBe(leadId)
    expect(await db.contact.count({ where: { workspace_id: a.workspaceId, phone_e164: { in: ["+15550003333", "+1 555-000-3333"] } } })).toBe(1)
    expect((await db.lead.findUnique({ where: { id: leadId } }))?.pushed_to_contacts).toBe(true)
  })

  it("skips an already-pushed lead and writes no duplicate activity", async () => {
    const res = await a.client.post<{ pushed: number; already_pushed: number }>(
      "/api/app/leads/push",
      { ids: [leadId] }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.pushed).toBe(0)
    expect(res.body.already_pushed).toBe(1)
    expect(
      await db.leadActivity.count({ where: { lead_id: leadId, type: "pushed_to_contacts" } })
    ).toBe(1)
  })

  it("creates a new contact from a lead that has no match", async () => {
    const lead = await db.lead.create({
      data: { workspace_id: a.workspaceId, name: "Fresh Bakery Downtown", phone: "+15550004444" },
    })
    const res = await a.client.post<{ pushed: number }>(`/api/app/leads/${lead.id}/push`)
    expect(res.status, res.text).toBe(200)
    expect(res.body.pushed).toBe(1)
    const contact = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, phone_e164: "+15550004444" },
    })
    expect(contact?.first_name).toBe("Fresh")
    expect(contact?.last_name).toBe("Bakery Downtown")
    expect(contact?.source).toBe("lead_scraper")
    expect(contact?.lead_id).toBe(lead.id)
  })

  it("does not create contacts for a lead without phone or email", async () => {
    const lead = await db.lead.create({
      data: { workspace_id: a.workspaceId, name: "No Contact Info" },
    })
    const res = await a.client.post<{ pushed: number; skipped: number }>("/api/app/leads/push", {
      ids: [lead.id],
    })
    expect(res.status).toBe(200)
    expect(res.body.pushed).toBe(0)
    expect(res.body.skipped).toBe(1)
  })
})

describe("scrape jobs", () => {
  it("queues a scrape job instead of fabricating leads", async () => {
    const before = await db.lead.count({ where: { workspace_id: a.workspaceId } })
    const res = await a.client.post<{ id: number; status: string; leads_found: number }>(
      "/api/app/leads/scrape",
      { keyword: "dentist", location: "Nowhere, ZZ", radius_meters: 250 }
    )
    expect(res.status, res.text).toBe(201)
    // Either still queued, or already failed by the worker with the Laravel
    // message — never "done" with invented businesses.
    expect(["pending", "running", "failed"]).toContain(res.body.status)
    expect(res.body.leads_found).toBe(0)
    expect(await db.lead.count({ where: { workspace_id: a.workspaceId } })).toBe(before)
  })

  it("rejects a radius under 100 m (Laravel min:100)", async () => {
    const res = await a.client.post("/api/app/leads/scrape", {
      keyword: "x",
      location: "y",
      radius_meters: 50,
    })
    expect(res.status).toBe(422)
  })

  it("no longer exposes the fake WhatsApp validation endpoint", async () => {
    const res = await a.client.post("/api/app/leads/validate", { ids: [1] })
    // The endpoint is gone; "validate" now falls through to /leads/[id],
    // which exposes no POST — either status proves it is unreachable.
    expect([404, 405]).toContain(res.status)
  })
})
