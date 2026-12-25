import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { randomUUID } from "node:crypto"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db } from "../helpers/db"

/**
 * Client reports — the date-range filter on the report pages, the CSV exports
 * that honour it, the per-campaign report and the tenant boundary on all of
 * them. Rows are written straight through Prisma (no worker runs in tests);
 * the "old" rows sit outside the requested window so the filter is observable.
 */

let a: TestTenant
let b: TestTenant
let campaignUuid: string
let campaignId: number
let bCampaignUuid: string
let chatbotId: number

const ymd = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)
const csvRows = (text: string) => text.trim().split(/\r?\n/).filter(Boolean)

beforeAll(async () => {
  a = await createTenant("rep-a")
  b = await createTenant("rep-b")

  const contact = await db.contact.create({
    data: {
      uuid: randomUUID(),
      workspace_id: a.workspaceId,
      first_name: "Report",
      last_name: "Contact",
      phone_e164: "+15559990001",
    },
  })

  // Two conversations: one inside the last 7 days, one 40 days old.
  for (const age of [1, 40]) {
    const conv = await db.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: a.workspaceId,
        contact_id: contact.id,
        status: "resolved",
        assigned_user_id: a.userId,
        created_at: daysAgo(age),
        first_response_at: new Date(daysAgo(age).getTime() + 120_000),
        resolved_at: new Date(daysAgo(age).getTime() + 600_000),
        last_message_at: daysAgo(age),
      },
    })
    await db.message.createMany({
      data: [
        { conversation_id: conv.id, direction: "in", channel: "whatsapp", body: "hi", created_at: daysAgo(age) },
        {
          conversation_id: conv.id,
          direction: "out",
          channel: "whatsapp",
          body: "hello",
          status: "sent",
          sent_at: new Date(daysAgo(age).getTime() + 120_000),
          created_at: new Date(daysAgo(age).getTime() + 120_000),
        },
      ],
    })
  }

  const chatbot = await db.aiChatbot.create({
    data: { uuid: randomUUID(), workspace_id: a.workspaceId, name: "Report bot" },
  })
  chatbotId = chatbot.id
  await db.aiRun.createMany({
    data: [
      { chatbot_id: chatbot.id, prompt_tokens: 10, completion_tokens: 5, cost_cents: 1, latency_ms: 100, model: "m", status: "ok", created_at: daysAgo(1) },
      { chatbot_id: chatbot.id, prompt_tokens: 10, completion_tokens: 5, cost_cents: 1, latency_ms: 100, model: "m", status: "error", created_at: daysAgo(2) },
      { chatbot_id: chatbot.id, prompt_tokens: 10, completion_tokens: 5, cost_cents: 1, latency_ms: 100, model: "m", status: "ok", created_at: daysAgo(40) },
    ],
  })

  const campaign = await db.campaign.create({
    data: { uuid: randomUUID(), workspace_id: a.workspaceId, name: "Report campaign", channel: "whatsapp", status: "completed" },
  })
  campaignUuid = campaign.uuid
  campaignId = campaign.id
  const c2 = await db.contact.create({
    data: { uuid: randomUUID(), workspace_id: a.workspaceId, first_name: "Second", phone_e164: "+15559990002" },
  })
  await db.campaignRecipient.createMany({
    data: [
      { campaign_id: campaign.id, contact_id: contact.id, status: "read", sent_at: daysAgo(1), delivered_at: daysAgo(1), read_at: daysAgo(1) },
      { campaign_id: campaign.id, contact_id: c2.id, status: "failed", failed_reason: "Number not on WhatsApp" },
    ],
  })

  const other = await db.campaign.create({
    data: { uuid: randomUUID(), workspace_id: b.workspaceId, name: "B campaign", channel: "sms", status: "draft" },
  })
  bCampaignUuid = other.uuid
}, 90_000)

afterAll(async () => {
  const wsIds = [a.workspaceId, b.workspaceId]
  await db.aiRun.deleteMany({ where: { chatbot_id: chatbotId } })
  await db.aiChatbot.deleteMany({ where: { workspace_id: { in: wsIds } } })
  await db.campaign.deleteMany({ where: { workspace_id: { in: wsIds } } })
  await db.conversation.deleteMany({ where: { workspace_id: { in: wsIds } } })
  for (const t of [a, b]) await t.destroy()
})

describe("report pages accept a from/to range", () => {
  const pages = ["/app/reports/ai", "/app/reports/inbox", "/app/reports/automations", "/app/reports/social"]

  it("render with the default and an explicit range", async () => {
    for (const page of pages) {
      const plain = await a.client.raw(page)
      expect(plain.status, page).toBe(200)
      const ranged = await a.client.raw(`${page}?from=${ymd(daysAgo(6))}&to=${ymd(new Date())}`)
      expect(ranged.status, `${page} ranged`).toBe(200)
      const garbage = await a.client.raw(`${page}?from=junk&to=2026-02-31`)
      expect(garbage.status, `${page} garbage range`).toBe(200)
    }
  })

  it("the per-campaign report renders, filters and paginates", async () => {
    const res = await a.client.raw(`/app/reports/campaigns/${campaignUuid}`)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain("Report campaign")
    expect(html).toContain("Number not on WhatsApp")

    const filtered = await a.client.raw(`/app/reports/campaigns/${campaignUuid}?status=failed&page=1`)
    expect(filtered.status).toBe(200)
    expect(await filtered.text()).toContain("Number not on WhatsApp")
  })

  it("another tenant's campaign report is a 404", async () => {
    const res = await a.client.raw(`/app/reports/campaigns/${bCampaignUuid}`)
    expect(res.status).toBe(404)
    const mine = await b.client.raw(`/app/reports/campaigns/${bCampaignUuid}`)
    expect(mine.status).toBe(200)
  })
})

describe("CSV exports honour the range and the tenant", () => {
  it("ai-runs export: full history without a range, filtered with one", async () => {
    const all = await a.client.request("/api/app/reports/exports/ai-runs")
    expect(all.status).toBe(200)
    expect(all.headers.get("content-type")).toContain("text/csv")
    expect(csvRows(all.text)).toHaveLength(1 + 3)

    const week = await a.client.request(
      `/api/app/reports/exports/ai-runs?from=${ymd(daysAgo(6))}&to=${ymd(new Date())}`
    )
    expect(csvRows(week.text)).toHaveLength(1 + 2)

    // Tenant B has no chatbots — header only, never A's rows.
    const other = await b.client.request("/api/app/reports/exports/ai-runs")
    expect(csvRows(other.text)).toHaveLength(1)
  })

  it("conversations export narrows by created_at", async () => {
    const all = await a.client.request("/api/app/reports/exports/conversations")
    expect(csvRows(all.text)).toHaveLength(1 + 2)
    const week = await a.client.request(
      `/api/app/reports/exports/conversations?from=${ymd(daysAgo(6))}&to=${ymd(new Date())}`
    )
    expect(csvRows(week.text)).toHaveLength(1 + 1)
  })

  it("campaign recipients export applies the status filter and the tenant boundary", async () => {
    const all = await a.client.request(`/api/app/reports/exports/campaign-recipients/${campaignUuid}`)
    expect(all.status).toBe(200)
    expect(csvRows(all.text)).toHaveLength(1 + 2)

    const failed = await a.client.request(
      `/api/app/reports/exports/campaign-recipients/${campaignUuid}?status=failed`
    )
    expect(csvRows(failed.text)).toHaveLength(1 + 1)
    expect(failed.text).toContain("Number not on WhatsApp")

    const byId = await a.client.request(`/api/app/reports/exports/campaign-recipients/${campaignId}`)
    expect(byId.status).toBe(200)

    const cross = await b.client.request(`/api/app/reports/exports/campaign-recipients/${campaignUuid}`)
    expect(cross.status).toBe(404)
  })

  it("agent leaderboard export lists the assigned agent for the window only", async () => {
    const week = await a.client.request(
      `/api/app/reports/exports/agent-leaderboard?from=${ymd(daysAgo(6))}&to=${ymd(new Date())}`
    )
    expect(week.status).toBe(200)
    const rows = csvRows(week.text)
    // src/lib/csv.ts quotes every cell, as all the other exports do.
    expect(rows[0]).toBe('"Agent","Conversations Handled","Avg First Response (min)"')
    expect(rows).toHaveLength(2)
    expect(rows[1]).toContain("Test rep-a")
    expect(rows[1].endsWith(',"1","2"')).toBe(true)

    const empty = await b.client.request("/api/app/reports/exports/agent-leaderboard")
    expect(csvRows(empty.text)).toHaveLength(1)
  })
})

describe("dashboard", () => {
  it("renders with each preset range", async () => {
    for (const range of ["7", "30", "90", "nonsense"]) {
      const res = await a.client.raw(`/app?range=${range}`)
      expect(res.status, `range=${range}`).toBe(200)
    }
    const html = await (await a.client.raw("/app?range=7")).text()
    expect(html).toContain("Messages sent")
    expect(html).toContain("Agent leaderboard")
    expect(html).toContain("Current Plan")
  })
})
