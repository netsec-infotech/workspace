import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"
import { BearerClient } from "../helpers/http"
import { mintToken } from "@/lib/bearer"
import { encodeAccessToken } from "@/modules/social/services/token"
import { currentPeriod } from "@/lib/usage"

/**
 * Social post lifecycle guards, plan limits and API v1 metering — the HTTP
 * side of Laravel's ScheduledPostPipelineTest / SocialPostApiController.
 * Publishing itself runs in the worker and is covered by the unit suite.
 */

let a: TestTenant
let b: TestTenant
let accountId: number
let planId: number | null = null

const future = () => new Date(Date.now() + 3_600_000).toISOString()

async function usage(workspaceId: number): Promise<number> {
  const row = await db.usageMeter.findUnique({
    where: {
      workspace_id_metric_period: { workspace_id: workspaceId, metric: "social_posts", period: currentPeriod() },
    },
  })
  return row?.value ?? 0
}

beforeAll(async () => {
  a = await createTenant("soc-a")
  b = await createTenant("soc-b")
  const row = await db.socialMediaAccount.create({
    data: {
      workspace_id: a.workspaceId,
      network: "twitter",
      account_id: uniq("tw").slice(0, 60),
      name: "Test X",
      access_token: encodeAccessToken("fake-token"),
      active: true,
    },
  })
  accountId = row.id
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.socialMediaPostAccount.deleteMany({ where: { post: { workspace_id: t.workspaceId } } })
    await db.socialMediaPost.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.socialMediaAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.usageMeter.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.subscription.deleteMany({ where: { user_id: t.userId } })
    await db.personalAccessToken.deleteMany({ where: { tokenable_id: t.userId } })
  }
  if (planId) await db.plan.deleteMany({ where: { id: planId } })
  await a?.destroy()
  await b?.destroy()
})

describe("post lifecycle guards", () => {
  let draftId: number
  let scheduledId: number

  it("creates a draft-less scheduled post and a draft via cancel", async () => {
    const res = await a.client.post<{ id: number; status: string }>("/api/app/social/posts", {
      body: "Scheduled one",
      target_accounts: [accountId],
      scheduled_at: future(),
      timezone: "Asia/Dhaka",
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.status).toBe("scheduled")
    scheduledId = res.body.id

    const other = await a.client.post<{ id: number }>("/api/app/social/posts", {
      body: "Will become a draft",
      target_accounts: [accountId],
      scheduled_at: future(),
    })
    const cancel = await a.client.post<{ status: string; scheduled_at: string | null }>(
      `/api/app/social/posts/${other.body.id}/cancel`
    )
    expect(cancel.status, cancel.text).toBe(200)
    expect(cancel.body.status).toBe("draft")
    expect(cancel.body.scheduled_at).toBeNull()
    draftId = other.body.id
  })

  it("creating a post does not meter usage (metered on successful publish only)", async () => {
    expect(await usage(a.workspaceId)).toBe(0)
  })

  it("rejects a schedule in the past", async () => {
    const res = await a.client.post<{ errors?: Record<string, string[]> }>("/api/app/social/posts", {
      body: "Too late",
      target_accounts: [accountId],
      scheduled_at: new Date(Date.now() - 600_000).toISOString(),
    })
    expect(res.status).toBe(422)
    expect(res.body.errors?.scheduled_at).toBeTruthy()
  })

  it("only scheduled posts can be cancelled", async () => {
    const res = await a.client.post<{ message: string }>(`/api/app/social/posts/${draftId}/cancel`)
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/Only scheduled posts/)
  })

  it("refuses to publish a post that is already published or publishing", async () => {
    await db.socialMediaPost.update({ where: { id: draftId }, data: { status: "published" } })
    expect((await a.client.post(`/api/app/social/posts/${draftId}/publish`)).status).toBe(422)
    await db.socialMediaPost.update({ where: { id: draftId }, data: { status: "publishing" } })
    expect((await a.client.post(`/api/app/social/posts/${draftId}/publish`)).status).toBe(422)
  })

  it("refuses to edit or delete a post that is being published", async () => {
    const put = await a.client.put(`/api/app/social/posts/${draftId}`, {
      body: "edit",
      target_accounts: [accountId],
    })
    expect(put.status).toBe(403)
    const del = await a.client.request(`/api/app/social/posts/${draftId}`, { method: "DELETE" })
    expect(del.status).toBe(422)
    await db.socialMediaPost.update({ where: { id: draftId }, data: { status: "draft" } })
  })

  it("publish-now clears the schedule and queues the post", async () => {
    const res = await a.client.post<{ status: string; scheduled_at: string | null }>(
      `/api/app/social/posts/${scheduledId}/publish`
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.scheduled_at).toBeNull()
    // A running worker may already have picked the job up with the fake token.
    expect(["publishing", "failed", "published"]).toContain(res.body.status)
  })

  it("another tenant cannot publish, cancel or delete the post", async () => {
    expect((await b.client.post(`/api/app/social/posts/${draftId}/publish`)).status).toBe(404)
    expect((await b.client.post(`/api/app/social/posts/${draftId}/cancel`)).status).toBe(404)
    expect((await b.client.request(`/api/app/social/posts/${draftId}`, { method: "DELETE" })).status).toBe(404)
    expect(await db.socialMediaPost.count({ where: { id: draftId } })).toBe(1)
  })

  it("filters the list by network and status", async () => {
    const res = await a.client.get<{ data: Array<{ id: number }>; total: number }>(
      "/api/app/social/posts?network=twitter&status=draft"
    )
    expect(res.status).toBe(200)
    expect(res.body.data.map((p) => p.id)).toContain(draftId)
    // A network with no accounts applies no filter (SocialPostController@index).
    const none = await a.client.get<{ total: number }>("/api/app/social/posts?network=tiktok")
    expect(none.status).toBe(200)
    expect(none.body.total).toBeGreaterThan(0)
  })

  it("deletes a draft", async () => {
    const del = await a.client.request(`/api/app/social/posts/${draftId}`, { method: "DELETE" })
    expect(del.status).toBe(204)
    expect(await db.socialMediaPost.count({ where: { id: draftId } })).toBe(0)
  })
})

describe("API v1 social posts", () => {
  let token: string

  beforeAll(async () => {
    token = (await mintToken(a.userId, "social", ["social:write"])).plainTextToken
  })

  it("lists only active accounts", async () => {
    const res = await new BearerClient(token).get<{ data: Array<{ id: number }> }>("/api/v1/social/accounts")
    expect(res.status).toBe(200)
    expect(res.body.data.map((x) => x.id)).toContain(accountId)
  })

  it("schedules a post without touching the usage meter (no double metering)", async () => {
    const before = await usage(a.workspaceId)
    const res = await new BearerClient(token).post<{ id: number; status: string; scheduled_at: string }>(
      "/api/v1/social/posts",
      { body: "via api", account_ids: [accountId], scheduled_at: future() }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.status).toBe("scheduled")
    expect(await usage(a.workspaceId)).toBe(before)
  })

  it("rejects an unparseable or past scheduled_at with 422, not 500", async () => {
    const bad = await new BearerClient(token).post("/api/v1/social/posts", {
      body: "x",
      account_ids: [accountId],
      scheduled_at: "next tuesday",
    })
    expect(bad.status).toBe(422)
    const past = await new BearerClient(token).post("/api/v1/social/posts", {
      body: "x",
      account_ids: [accountId],
      scheduled_at: "2020-01-01T00:00:00Z",
    })
    expect(past.status).toBe(422)
  })

  it("rejects account ids from another workspace", async () => {
    const bToken = (await mintToken(b.userId, "social-b", ["social:write"])).plainTextToken
    const res = await new BearerClient(bToken).post<{ error?: string }>("/api/v1/social/posts", {
      body: "x",
      account_ids: [accountId],
      scheduled_at: future(),
    })
    expect(res.status).toBe(422)
    expect(res.body.error).toMatch(/account_ids are invalid/)
  })
})

describe("plan limits", () => {
  it("returns 402 once the monthly social_posts limit is used up", async () => {
    const plan = await db.plan.create({
      data: {
        name: "Social QA",
        slug: `social-qa-${uniq("p")}`,
        price_cents: 0,
        currency_code: "USD",
        limits: { social_posts_per_month: 1 },
      },
    })
    planId = plan.id
    await db.subscription.create({
      data: {
        user_id: a.userId,
        plan_id: plan.id,
        status: "active",
        gateway: "manual",
        gateway_subscription_id: uniq("sub"),
        starts_at: new Date(),
      },
    })
    await db.usageMeter.upsert({
      where: {
        workspace_id_metric_period: { workspace_id: a.workspaceId, metric: "social_posts", period: currentPeriod() },
      },
      create: { workspace_id: a.workspaceId, metric: "social_posts", period: currentPeriod(), value: 1 },
      update: { value: 1 },
    })

    const res = await a.client.post<{ upgrade_required?: boolean }>("/api/app/social/posts", {
      body: "over the limit",
      target_accounts: [accountId],
      scheduled_at: future(),
    })
    expect(res.status).toBe(402)
    expect(res.body.upgrade_required).toBe(true)

    const bulk = await a.client.post("/api/app/social/posts/bulk", {
      posts: [{ body: "bulk", target_accounts: [accountId] }],
    })
    expect(bulk.status).toBe(402)
  })
})
