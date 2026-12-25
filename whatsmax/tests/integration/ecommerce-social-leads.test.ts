import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"
import { encodeAccessToken } from "@/modules/social/services/token"

/**
 * E-commerce, social and leads modules over HTTP.
 *
 * The store-connect path is exercised for its *rejection* behaviour (SSRF guard
 * and validation) rather than a successful connect, which would require live
 * Shopify/Woo credentials.
 */

let a: TestTenant
let b: TestTenant

beforeAll(async () => {
  a = await createTenant("com-a")
  b = await createTenant("com-b")
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.lead.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.socialMediaPostAccount.deleteMany({
      where: { post: { workspace_id: t.workspaceId } },
    })
    await db.socialMediaPost.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.socialMediaAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.ecommerceStore.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("ecommerce stores", () => {
  it("rejects a WooCommerce store pointed at loopback (SSRF)", async () => {
    const res = await a.client.post<{ message: string; errors?: Record<string, string[]> }>(
      "/api/app/ecommerce/stores",
      {
        platform: "woocommerce",
        name: "Internal",
        domain: "http://127.0.0.1:8080",
        credentials: { consumer_key: "ck", consumer_secret: "cs" },
      }
    )
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/public host/i)
    expect(await db.ecommerceStore.count({ where: { workspace_id: a.workspaceId } })).toBe(0)
  })

  it("rejects the cloud metadata address", async () => {
    const res = await a.client.post("/api/app/ecommerce/stores", {
      platform: "woocommerce",
      domain: "http://169.254.169.254/",
      credentials: { consumer_key: "ck", consumer_secret: "cs" },
    })
    expect(res.status).toBe(422)
  })

  it("rejects a non-myshopify Shopify domain", async () => {
    const res = await a.client.post("/api/app/ecommerce/stores", {
      platform: "shopify",
      domain: "acme.myshopify.com.evil.test",
      credentials: { access_token: "shpat_x" },
    })
    expect(res.status).toBe(422)
  })

  it("rejects an unsupported platform", async () => {
    const res = await a.client.post("/api/app/ecommerce/stores", {
      platform: "magento",
      domain: "https://8.8.8.8",
      credentials: {},
    })
    expect(res.status).toBe(422)
  })

  it("requires a domain", async () => {
    const res = await a.client.post("/api/app/ecommerce/stores", {
      platform: "shopify",
      domain: "",
      credentials: {},
    })
    expect(res.status).toBe(422)
  })

  it("lists stores scoped to the workspace", async () => {
    const res = await a.client.get<unknown[]>("/api/app/ecommerce/stores")
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  it("never returns raw credentials in the store list", async () => {
    const store = await db.ecommerceStore.create({
      data: {
        workspace_id: a.workspaceId,
        uuid: crypto.randomUUID(),
        platform: "shopify",
        name: "Seeded",
        domain: "seeded.myshopify.com",
        credentials: "encrypted-blob-placeholder",
        webhook_secret: uniq("ws").slice(0, 40),
        status: "connected",
      },
    })
    const res = await a.client.get<Array<Record<string, unknown>>>("/api/app/ecommerce/stores")
    expect(res.body).toHaveLength(1)
    expect(res.body[0]).not.toHaveProperty("credentials")
    expect(res.body[0]).not.toHaveProperty("webhook_secret")
    expect(res.text).not.toContain("encrypted-blob-placeholder")
    expect(res.body[0].id, "the public id must be the uuid, not the numeric pk").toBe(store.uuid)
  })

  it("hides stores from another tenant", async () => {
    const res = await b.client.get<unknown[]>("/api/app/ecommerce/stores")
    expect(res.body).toEqual([])
  })

  it("refuses another tenant's store sync, test and delete", async () => {
    const store = await db.ecommerceStore.findFirst({ where: { workspace_id: a.workspaceId } })
    expect((await b.client.post(`/api/app/ecommerce/stores/${store!.uuid}/sync`)).status).toBe(404)
    expect((await b.client.post(`/api/app/ecommerce/stores/${store!.uuid}/test`)).status).toBe(404)
    expect((await b.client.delete(`/api/app/ecommerce/stores/${store!.uuid}`)).status).toBe(404)
    expect(await db.ecommerceStore.findFirst({ where: { id: store!.id } })).toBeTruthy()
  })

  it("lists orders and products scoped to the workspace", async () => {
    for (const path of ["/api/app/ecommerce/orders", "/api/app/ecommerce/products"]) {
      const res = await a.client.get(path)
      expect(res.status, path).toBe(200)
    }
  })
})

describe("social accounts and posts", () => {
  let accountId: number
  let postId: number
  const SECRET_TOKEN = "ya29-secret-social-token"

  // Manual connect now verifies the pasted token against the platform
  // (SocialAccountController@manualConnect), so a connected account is seeded
  // the way the OAuth callback stores it; the API itself is covered below.
  it("seeds a connected account with the token encrypted", async () => {
    const row = await db.socialMediaAccount.create({
      data: {
        workspace_id: a.workspaceId,
        network: "facebook",
        account_id: uniq("page").slice(0, 60),
        name: "Test Page",
        access_token: encodeAccessToken(SECRET_TOKEN),
        active: true,
      },
    })
    accountId = row.id
    const res = await a.client.get<Array<{ id: number; active: boolean; needs_reconnect: boolean }>>(
      "/api/app/social/accounts"
    )
    expect(res.status).toBe(200)
    const mine = res.body.find((x) => x.id === accountId)
    expect(mine?.active).toBe(true)
    expect(mine?.needs_reconnect).toBe(false)
  })

  it("rejects an unsupported network", async () => {
    const res = await a.client.post("/api/app/social/accounts", {
      network: "myspace",
      access_token: "t",
    })
    expect(res.status).toBe(422)
  })

  it("rejects a manual connect whose token the platform does not accept", async () => {
    const res = await a.client.post<{ message: string }>("/api/app/social/accounts/manual/linkedin", {
      access_token: "definitely-not-a-real-linkedin-token",
    })
    expect(res.status, res.text).toBe(422)
    expect(res.body.message).toMatch(/rejected the token/i)
    expect(await db.socialMediaAccount.count({ where: { workspace_id: a.workspaceId, network: "linkedin" } })).toBe(0)
  })

  it("requires a page id for Meta manual connects", async () => {
    const res = await a.client.post<{ errors?: Record<string, string[]> }>(
      "/api/app/social/accounts/manual/facebook",
      { access_token: "t" }
    )
    expect(res.status).toBe(422)
    expect(res.body.errors?.page_id).toBeTruthy()
  })

  it("never returns the stored access token", async () => {
    const res = await a.client.get("/api/app/social/accounts")
    expect(res.status).toBe(200)
    expect(res.text).not.toContain(SECRET_TOKEN)
  })

  it("stores the access token encrypted at rest", async () => {
    const row = await db.socialMediaAccount.findUnique({ where: { id: accountId } })
    expect(row?.access_token).toBeTruthy()
    expect(row!.access_token).not.toContain(SECRET_TOKEN)
  })

  it("creates a scheduled post targeting the account", async () => {
    const res = await a.client.post<{ id: number }>("/api/app/social/posts", {
      body: "Hello from the test suite",
      target_accounts: [accountId],
      scheduled_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
    expect(res.status, res.text).toBeLessThan(300)

    const post = await db.socialMediaPost.findFirst({ where: { workspace_id: a.workspaceId } })
    expect(post).toBeTruthy()
    expect(post!.body).toContain("Hello from the test suite")
    expect(post!.scheduled_at).toBeTruthy()
    postId = post!.id
  })

  it("rejects a post with an empty body", async () => {
    const res = await a.client.post("/api/app/social/posts", {
      body: "",
      target_accounts: [accountId],
    })
    expect(res.status).toBe(422)
  })

  it("rejects a post with no target accounts", async () => {
    const res = await a.client.post("/api/app/social/posts", { body: "hi", target_accounts: [] })
    expect(res.status).toBe(422)
  })

  it("refuses to target another tenant's account", async () => {
    const res = await b.client.post("/api/app/social/posts", {
      body: "cross-tenant post",
      target_accounts: [accountId],
    })
    expect([403, 404, 422], `got ${res.status}: ${res.text}`).toContain(res.status)

    const leaked = await db.socialMediaPostAccount.count({ where: { social_account_id: accountId } })
    const own = await db.socialMediaPost.count({ where: { workspace_id: b.workspaceId } })
    expect(leaked + own === 0 || own === 0).toBe(true)
  })

  it("404s another tenant's post", async () => {
    expect((await b.client.get(`/api/app/social/posts/${postId}`)).status).toBe(404)
    expect((await b.client.post(`/api/app/social/posts/${postId}/cancel`)).status).toBe(404)
  })

  it("hides accounts from another tenant", async () => {
    const res = await b.client.get<Array<{ id: number }>>("/api/app/social/accounts")
    expect(res.body.map((x) => x.id)).not.toContain(accountId)
  })
})

describe("leads", () => {
  let leadId: number

  it("lists leads", async () => {
    const res = await a.client.get("/api/app/leads")
    expect(res.status).toBe(200)
  })

  // The fake "Validate WhatsApp" endpoint was removed (it does not exist in
  // Laravel); the same ownership checks now run against push-to-contacts.
  it("pushes a lead this workspace owns to contacts", async () => {
    const lead = await db.lead.create({
      data: {
        workspace_id: a.workspaceId,
        name: "Test Lead",
        phone: "+15551112222",
        city: "Testville",
      },
    })
    leadId = lead.id

    const res = await a.client.post<{ pushed?: number }>("/api/app/leads/push", {
      ids: [leadId],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.pushed).toBe(1)
    expect([404, 405]).toContain(
      (await a.client.post("/api/app/leads/validate", { ids: [leadId] })).status
    )
  })

  it("rejects an empty id list", async () => {
    expect((await a.client.post("/api/app/leads/push", { ids: [] })).status).toBe(422)
  })

  it("does not act on another tenant's lead ids", async () => {
    const res = await b.client.post<{ pushed?: number }>("/api/app/leads/push", { ids: [leadId] })
    expect(res.status).toBeLessThan(500)
    expect(res.body.pushed ?? 0).toBe(0)

    const row = await db.lead.findFirst({ where: { id: leadId } })
    expect(row?.workspace_id, "the lead must stay in workspace A").toBe(a.workspaceId)
    expect(
      await db.contact.count({ where: { workspace_id: b.workspaceId, phone_e164: "+15551112222" } })
    ).toBe(0)
  })

  it("refuses to delete another tenant's lead", async () => {
    const res = await b.client.delete(`/api/app/leads/${leadId}`)
    expect([403, 404]).toContain(res.status)
    expect(await db.lead.findFirst({ where: { id: leadId } })).toBeTruthy()
  })

  it("hides leads from another tenant's list", async () => {
    const res = await b.client.get<{ data?: Array<{ id: number }> } | Array<{ id: number }>>(
      "/api/app/leads"
    )
    const list = Array.isArray(res.body) ? res.body : (res.body.data ?? [])
    expect(list.map((l) => l.id)).not.toContain(leadId)
  })

  it("rejects a scrape job with no query", async () => {
    const res = await a.client.post("/api/app/leads/scrape", {})
    expect(res.status).toBe(422)
  })
})
