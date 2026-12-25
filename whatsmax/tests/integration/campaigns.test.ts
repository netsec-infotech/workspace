import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * Broadcasting module — campaign lifecycle (draft → queued → paused → queued),
 * audience resolution with per-channel opt-in filtering, and the state-machine
 * guards that stop a campaign being launched or paused from the wrong state.
 *
 * No BullMQ worker runs during tests, so a launched campaign parks in `queued`
 * and nothing is actually delivered.
 */

let a: TestTenant
let b: TestTenant
let segmentId: number

beforeAll(async () => {
  a = await createTenant("camp-a")
  b = await createTenant("camp-b")

  // Three contacts with different opt-in shapes so the deliverability filter
  // has something to actually filter.
  await a.client.post("/api/app/contacts", {
    phone_e164: "+15558880001",
    email: `${uniq("all")}@example.com`,
    first_name: "OptedIn",
    opt_in_whatsapp: true,
    opt_in_sms: true,
    opt_in_email: true,
  })
  await a.client.post("/api/app/contacts", {
    phone_e164: "+15558880002",
    email: `${uniq("emailonly")}@example.com`,
    first_name: "EmailOnly",
    opt_in_whatsapp: false,
    opt_in_sms: false,
    opt_in_email: true,
  })
  await a.client.post("/api/app/contacts", {
    first_name: "NoContactDetails",
    opt_in_email: true,
  })

  const seg = await a.client.post<{ id: number }>("/api/app/segments", {
    name: uniq("camp-seg"),
    type: "static",
  })
  segmentId = seg.body.id
  const contacts = await db.contact.findMany({
    where: { workspace_id: a.workspaceId },
    select: { id: true },
  })
  await a.client.post(`/api/app/segments/${segmentId}/contacts`, {
    contact_ids: contacts.map((c) => c.id),
  })
}, 90_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    const campaigns = await db.campaign.findMany({
      where: { workspace_id: t.workspaceId },
      select: { id: true },
    })
    const ids = campaigns.map((c) => c.id)
    if (ids.length) {
      await db.campaignRecipient.deleteMany({ where: { campaign_id: { in: ids } } })
      await db.campaign.deleteMany({ where: { id: { in: ids } } })
    }
  }
  await a?.destroy()
  await b?.destroy()
})

const emailCampaign = (over: Record<string, unknown> = {}) => ({
  name: uniq("camp"),
  channel: "email",
  audience_type: "segment",
  audience_ref: String(segmentId),
  subject: "Spring news",
  body_text: "Hello {{contact.first_name}}",
  ...over,
})

describe("audience preview", () => {
  it("counts email-deliverable contacts (opt-in + address present)", async () => {
    const res = await a.client.post<{ matched: number; deliverable: number }>(
      "/api/app/campaigns/audience-preview",
      { channel: "email", audience_type: "segment", audience_ref: String(segmentId) }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.matched).toBe(3)
    // The contact with no email address is matched but not deliverable.
    expect(res.body.deliverable).toBe(2)
  })

  it("counts whatsapp-deliverable contacts (opt-in + phone present)", async () => {
    const res = await a.client.post<{ matched: number; deliverable: number }>(
      "/api/app/campaigns/audience-preview",
      { channel: "whatsapp", audience_type: "segment", audience_ref: String(segmentId) }
    )
    expect(res.body.matched).toBe(3)
    expect(res.body.deliverable, "only the fully opted-in contact has WhatsApp").toBe(1)
  })

  it("returns zero for an empty segment rather than erroring", async () => {
    const empty = await a.client.post<{ id: number }>("/api/app/segments", {
      name: uniq("empty-seg"),
      type: "static",
    })
    const res = await a.client.post<{ matched: number; deliverable: number }>(
      "/api/app/campaigns/audience-preview",
      { channel: "email", audience_type: "segment", audience_ref: String(empty.body.id) }
    )
    expect(res.status).toBe(200)
    expect(res.body.matched).toBe(0)
    expect(res.body.deliverable).toBe(0)
  })

  it("rejects an unknown channel", async () => {
    const res = await a.client.post("/api/app/campaigns/audience-preview", {
      channel: "carrier-pigeon",
      audience_type: "segment",
    })
    expect(res.status).toBe(422)
  })

  it("does not resolve another tenant's segment", async () => {
    const res = await b.client.post<{ matched: number; deliverable: number }>(
      "/api/app/campaigns/audience-preview",
      { channel: "email", audience_type: "segment", audience_ref: String(segmentId) }
    )
    expect(res.status).toBe(200)
    expect(res.body.matched).toBe(0)
  })
})

describe("campaign drafts", () => {
  let uuid: string

  it("creates a draft on first autosave", async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns/draft", {
      name: uniq("draft"),
      channel: "email",
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.uuid).toBeTruthy()
    uuid = res.body.uuid

    const row = await db.campaign.findFirst({ where: { uuid } })
    expect(row?.status).toBe("draft")
    expect(row?.workspace_id).toBe(a.workspaceId)
  })

  it("updates the same draft on subsequent autosaves instead of duplicating", async () => {
    const before = await db.campaign.count({ where: { workspace_id: a.workspaceId } })
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns/draft", {
      uuid,
      name: "Renamed draft",
      channel: "email",
      audience_type: "segment",
      audience_ref: String(segmentId),
    })
    expect(res.body.uuid).toBe(uuid)
    expect(await db.campaign.count({ where: { workspace_id: a.workspaceId } })).toBe(before)
    expect((await db.campaign.findFirst({ where: { uuid } }))?.name).toBe("Renamed draft")
  })

  it("requires a name and channel", async () => {
    expect((await a.client.post("/api/app/campaigns/draft", { channel: "email" })).status).toBe(422)
    expect((await a.client.post("/api/app/campaigns/draft", { name: "x" })).status).toBe(422)
  })

  it("does not let another tenant hijack the draft by uuid", async () => {
    const res = await b.client.post<{ uuid: string }>("/api/app/campaigns/draft", {
      uuid,
      name: "Stolen",
      channel: "email",
    })
    // Either rejected, or a brand-new draft in B's own workspace — never an edit of A's.
    if (res.status === 200) expect(res.body.uuid).not.toBe(uuid)
    expect((await db.campaign.findFirst({ where: { uuid } }))?.name).toBe("Renamed draft")
  })
})

describe("campaign lifecycle", () => {
  let uuid: string

  it("creates a campaign", async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns", emailCampaign())
    expect(res.status, res.text).toBe(201)
    uuid = res.body.uuid
    expect((await db.campaign.findFirst({ where: { uuid } }))?.status).toBe("draft")
  })

  it("rejects a campaign with no name", async () => {
    const res = await a.client.post("/api/app/campaigns", emailCampaign({ name: "" }))
    expect(res.status).toBe(422)
  })

  it("rejects an unknown channel", async () => {
    const res = await a.client.post("/api/app/campaigns", emailCampaign({ channel: "fax" }))
    expect(res.status).toBe(422)
  })

  it("rejects a malformed schedule_at", async () => {
    const res = await a.client.post("/api/app/campaigns", emailCampaign({ schedule_at: "next tuesday" }))
    expect(res.status).toBe(422)
  })

  it("lists campaigns paginated (25/page) with their totals", async () => {
    const res = await a.client.get<{
      data: Array<{ uuid: string; status: string; totals_json: Record<string, number> }>
      meta: { total: number; page: number; per_page: number; last_page: number }
    }>("/api/app/campaigns")
    expect(res.status).toBe(200)
    expect(res.body.meta.per_page).toBe(25)
    const found = res.body.data.find((c) => c.uuid === uuid)
    expect(found).toBeTruthy()
    expect(found!.status).toBe("draft")
    expect(found!.totals_json.total ?? 0).toBe(0)
  })

  it("cannot be paused while it is still a draft", async () => {
    const res = await a.client.post<{ message: string }>(`/api/app/campaigns/${uuid}/pause`)
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/queued or sending/i)
  })

  it("cannot be resumed while it is still a draft", async () => {
    const res = await a.client.post<{ message: string }>(`/api/app/campaigns/${uuid}/resume`)
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/paused/i)
  })

  it("launches immediately when no schedule is given", async () => {
    const res = await a.client.post<{ status: string; scheduled: boolean }>(
      `/api/app/campaigns/${uuid}/launch`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.status).toBe("queued")
    expect(res.body.scheduled).toBe(false)
    expect((await db.campaign.findFirst({ where: { uuid } }))?.status).toBe("queued")
  })

  it("pauses a queued campaign", async () => {
    const res = await a.client.post<{ status: string }>(`/api/app/campaigns/${uuid}/pause`)
    expect(res.status).toBe(200)
    expect(res.body.status).toBe("paused")
    expect((await db.campaign.findFirst({ where: { uuid } }))?.status).toBe("paused")
  })

  it("resumes a paused campaign back to queued", async () => {
    const res = await a.client.post<{ status: string }>(`/api/app/campaigns/${uuid}/resume`)
    expect(res.status).toBe(200)
    expect((await db.campaign.findFirst({ where: { uuid } }))?.status).toBe("queued")
  })

  it("keeps a future schedule pending instead of dispatching now", async () => {
    const created = await a.client.post<{ uuid: string }>("/api/app/campaigns", emailCampaign())
    const future = new Date(Date.now() + 86_400_000).toISOString()
    const res = await a.client.post<{ scheduled: boolean }>(
      `/api/app/campaigns/${created.body.uuid}/launch`,
      { schedule_at: future }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.scheduled).toBe(true)

    const row = await db.campaign.findFirst({ where: { uuid: created.body.uuid } })
    expect(row?.status).toBe("queued")
    expect(row?.schedule_at?.toISOString()).toBe(future)
  })

  it("404s launching an unknown campaign", async () => {
    const res = await a.client.post("/api/app/campaigns/00000000-0000-0000-0000-000000000000/launch")
    expect(res.status).toBe(404)
  })

  it("refuses to launch a WhatsApp campaign with no WABA connected", async () => {
    const created = await a.client.post<{ uuid: string }>(
      "/api/app/campaigns",
      emailCampaign({ channel: "whatsapp", body_text: "hi" })
    )
    const res = await a.client.post<{ message: string }>(
      `/api/app/campaigns/${created.body.uuid}/launch`
    )
    expect(res.status).toBe(422)
    expect((await db.campaign.findFirst({ where: { uuid: created.body.uuid } }))?.status).toBe("draft")
  })
})

describe("test send", () => {
  let uuid: string

  beforeAll(async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns", emailCampaign())
    uuid = res.body.uuid
  })

  it("rejects an invalid email target", async () => {
    const res = await a.client.post(`/api/app/campaigns/${uuid}/test-send`, { email: "nope" })
    expect(res.status).toBe(422)
  })

  it("does not 500 when the target is valid but delivery is unconfigured", async () => {
    const res = await a.client.post(`/api/app/campaigns/${uuid}/test-send`, {
      email: "qa@example.com",
    })
    expect(res.status).toBeLessThan(500)
  })

  it("404s for another tenant's campaign", async () => {
    const res = await b.client.post(`/api/app/campaigns/${uuid}/test-send`, {
      email: "qa@example.com",
    })
    expect(res.status).toBe(404)
  })
})

describe("workspace isolation", () => {
  let uuid: string

  beforeAll(async () => {
    const res = await a.client.post<{ uuid: string }>("/api/app/campaigns", emailCampaign())
    uuid = res.body.uuid
  })

  it("excludes the campaign from another tenant's list", async () => {
    const res = await b.client.get<{ data: Array<{ uuid: string }> }>("/api/app/campaigns")
    expect(res.body.data.map((c) => c.uuid)).not.toContain(uuid)
  })

  it("404s reading, launching and pausing across tenants", async () => {
    expect((await b.client.get(`/api/app/campaigns/${uuid}`)).status).toBe(404)
    expect((await b.client.post(`/api/app/campaigns/${uuid}/launch`)).status).toBe(404)
    expect((await b.client.post(`/api/app/campaigns/${uuid}/pause`)).status).toBe(404)
    expect((await db.campaign.findFirst({ where: { uuid } }))?.status).toBe("draft")
  })

  it("404s reading another tenant's recipients", async () => {
    expect((await b.client.get(`/api/app/campaigns/${uuid}/recipients`)).status).toBe(404)
  })
})
