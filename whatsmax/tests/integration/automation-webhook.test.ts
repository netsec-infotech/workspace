import crypto from "node:crypto"
import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db } from "../helpers/db"
import { BASE_URL } from "../setup/env"

/**
 * Webhook automation end to end: a Shopify-shaped delivery arriving at the
 * public URL, with signature verification, event filtering, de-duplication,
 * contact creation from the payload, the delivery log and replay.
 *
 * Nothing is mocked — the requests go over HTTP to the running dev server
 * exactly as Shopify's would, signed the way Shopify signs them.
 */

const SECRET = "shpss_test_secret_value"

const ORDER = {
  id: 820982911946154508,
  order_number: 1001,
  total_price: "49.00",
  currency: "USD",
  customer: {
    first_name: "Priya",
    last_name: "Nair",
    email: "", // filled per-run so repeated runs don't collide
    phone: "",
  },
  line_items: [{ title: "Blue mug", quantity: 2 }],
}

function shopifyHeaders(body: string, topic: string, deliveryId: string, secret = SECRET) {
  return {
    "content-type": "application/json",
    "x-shopify-topic": topic,
    "x-shopify-webhook-id": deliveryId,
    "x-shopify-hmac-sha256": crypto.createHmac("sha256", secret).update(body).digest("base64"),
  }
}

let a: TestTenant
let b: TestTenant
let anon: Client
let uuid: string
let token: string
let automationId: number
let customerEmail: string
let customerPhone: string

/** POST to the public endpoint the way a platform would (no session cookie). */
async function deliver(body: string, headers: Record<string, string>) {
  const res = await fetch(`${BASE_URL}/api/webhooks/automation/${token}`, {
    method: "POST",
    headers,
    body,
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

function orderBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ...ORDER,
    ...overrides,
    customer: { ...ORDER.customer, email: customerEmail, phone: customerPhone, ...(overrides.customer ?? {}) },
  })
}

beforeAll(async () => {
  a = await createTenant("autowh-a")
  b = await createTenant("autowh-b")
  anon = new Client()

  const suffix = Date.now().toString(36)
  customerEmail = `priya.${suffix}@example.com`
  customerPhone = `+1415555${suffix.slice(-4).replace(/\D/g, "0").padStart(4, "0")}`

  const created = await a.client.post<{ uuid: string }>("/api/app/automations", {
    name: "Shopify order → WhatsApp",
    trigger_type: "webhook",
  })
  expect(created.status).toBe(201)
  uuid = created.body.uuid

  const withToken = await a.client.put<{ trigger_token: string }>(`/api/app/automations/${uuid}`, {
    generate_token: true,
  })
  token = withToken.body.trigger_token
  expect(token).toBeTruthy()

  // A minimal but real flow: one node, so an accepted delivery produces a run.
  const configured = await a.client.put(`/api/app/automations/${uuid}`, {
    status: "active",
    trigger_type: "webhook",
    nodes: [
      { id: "trigger-1", type: "trigger", position: { x: 0, y: 0 }, config: {} },
      {
        id: "tag-1",
        type: "add_tag",
        position: { x: 0, y: 120 },
        config: { tag: "shopify-order" },
      },
    ],
    edges: [{ from: "trigger-1", to: "tag-1" }],
    trigger_config: {
      webhook: {
        platform: "shopify",
        secret: SECRET,
        require_signature: true,
        events: ["orders/create"],
        mapping: { email: "customer.email", phone: "customer.phone" },
        create_contact: true,
      },
    },
  })
  expect(configured.status).toBe(200)

  const row = await db.automation.findFirst({ where: { uuid }, select: { id: true } })
  automationId = row!.id
})

afterAll(async () => {
  await db.automationWebhookDelivery.deleteMany({ where: { workspace_id: a.workspaceId } })
  await db.automationRun.deleteMany({ where: { automation_id: automationId } })
  await db.automation.deleteMany({ where: { workspace_id: a.workspaceId } })
  await db.contact.deleteMany({ where: { workspace_id: a.workspaceId } })
  await a.destroy()
  await b.destroy()
})

describe("the configured webhook", () => {
  it("never sends the signing secret back to the browser", async () => {
    const res = await a.client.get<{ trigger_config: Record<string, unknown> }>(
      `/api/app/automations/${uuid}`
    )
    expect(res.status).toBe(200)
    expect(res.text).not.toContain(SECRET)
    const webhook = res.body.trigger_config.webhook as Record<string, unknown>
    expect(webhook.has_secret).toBe(true)
    expect(webhook).not.toHaveProperty("secret")
    expect(webhook.platform).toBe("shopify")
  })

  it("keeps the stored secret when the builder saves the config it was given", async () => {
    const before = await a.client.get<{ trigger_config: { webhook: Record<string, unknown> } }>(
      `/api/app/automations/${uuid}`
    )
    // Exactly what the builder posts: the public shape, no secret field.
    const res = await a.client.put(`/api/app/automations/${uuid}`, {
      trigger_config: { webhook: before.body.trigger_config.webhook },
    })
    expect(res.status).toBe(200)

    // Proven by behaviour: a correctly signed delivery still verifies. The
    // throwaway customer needs its own phone as well as its own email —
    // matching is by either, and one contact may only have one run of an
    // automation in flight.
    const body = orderBody({
      customer: { email: `secret.check.${Date.now()}@example.com`, phone: "+14155550001" },
    })
    const delivery = await deliver(body, shopifyHeaders(body, "orders/create", `keep-${Date.now()}`))
    expect(delivery.status).toBe(202)
    expect(delivery.body.status).toBe("accepted")
  })

  it("answers a GET probe so a platform can validate the URL", async () => {
    const res = await fetch(`${BASE_URL}/api/webhooks/automation/${token}`)
    expect(res.status).toBe(200)
  })

  it("404s an unknown token", async () => {
    const res = await fetch(`${BASE_URL}/api/webhooks/automation/does-not-exist`, { method: "POST" })
    expect(res.status).toBe(404)
  })
})

describe("signature verification", () => {
  it("rejects a delivery signed with the wrong secret", async () => {
    const body = orderBody()
    const res = await deliver(body, shopifyHeaders(body, "orders/create", `bad-${Date.now()}`, "wrong-secret"))
    expect(res.status).toBe(401)

    const logged = await db.automationWebhookDelivery.findFirst({
      where: { automation_id: automationId, status: "unauthorized" },
      orderBy: { id: "desc" },
    })
    expect(logged).toBeTruthy()
    expect(logged!.error).toContain("Signature")
  })

  it("rejects an unsigned delivery when signatures are required", async () => {
    const body = orderBody()
    const res = await deliver(body, {
      "content-type": "application/json",
      "x-shopify-topic": "orders/create",
      "x-shopify-webhook-id": `unsigned-${Date.now()}`,
    })
    expect(res.status).toBe(401)
  })
})

describe("accepting a delivery", () => {
  const deliveryId = `accept-${Date.now()}`

  it("filters out events the trigger does not listen for", async () => {
    const body = orderBody()
    const res = await deliver(body, shopifyHeaders(body, "orders/cancelled", `filtered-${Date.now()}`))
    expect(res.status).toBe(202)
    expect(res.body.status).toBe("ignored")
  })

  it("creates the contact from the payload and starts a run", async () => {
    const body = orderBody()
    const res = await deliver(body, shopifyHeaders(body, "orders/create", deliveryId))
    expect(res.status).toBe(202)
    expect(res.body.status).toBe("accepted")
    expect(res.body.run_id).toBeTruthy()

    const contact = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, email: customerEmail },
    })
    expect(contact).toBeTruthy()
    expect(contact!.first_name).toBe("Priya")
    expect(contact!.phone_e164).toBe(customerPhone)

    const run = await db.automationRun.findFirst({
      where: { automation_id: automationId, contact_id: contact!.id },
      orderBy: { id: "desc" },
    })
    expect(run).toBeTruthy()
    // The payload travels with the run so message nodes can use its tokens.
    const context = run!.context as Record<string, unknown>
    expect(context["payload.customer.email"]).toBe(customerEmail)
    expect(context.webhook_event).toBe("orders/create")
  })

  it("ignores the platform's redelivery of the same event", async () => {
    const body = orderBody()
    const res = await deliver(body, shopifyHeaders(body, "orders/create", deliveryId))
    expect(res.status).toBe(202)
    expect(res.body.status).toBe("duplicate")
  })

  it("matches an existing contact instead of creating a second one", async () => {
    const body = orderBody({ order_number: 1002 })
    // (The run from the previous delivery is still pending — this asserts on
    // the contact, not on a second run, which the guard correctly prevents.)
    const res = await deliver(body, shopifyHeaders(body, "orders/create", `second-${Date.now()}`))
    expect(res.body.status).toBe("accepted")

    const count = await db.contact.count({
      where: { workspace_id: a.workspaceId, email: customerEmail },
    })
    expect(count).toBe(1)
  })
})

describe("the delivery log", () => {
  it("lists what arrived, with the token paths of the payload", async () => {
    const res = await a.client.get<
      { status: string; event: string | null; tokens: string[]; payload: Record<string, unknown> }[]
    >(`/api/app/automations/${uuid}/webhook-deliveries`)
    expect(res.status).toBe(200)
    expect(res.body.length).toBeGreaterThan(0)

    const accepted = res.body.find((d) => d.status === "accepted")
    expect(accepted).toBeTruthy()
    expect(accepted!.event).toBe("orders/create")
    expect(accepted!.tokens).toContain("payload.customer.email")
    expect(accepted!.payload.order_number).toBeTruthy()
  })

  it("replays a captured delivery against the current flow", async () => {
    // No queue worker runs in the test environment, so the run started above is
    // still "pending" and the one-run-per-contact guard would block the replay.
    // Closing it is what the worker would have done by now.
    await db.automationRun.updateMany({
      where: { automation_id: automationId, status: { in: ["pending", "running", "waiting"] } },
      data: { status: "completed", completed_at: new Date() },
    })

    const list = await a.client.get<{ id: number; status: string }[]>(
      `/api/app/automations/${uuid}/webhook-deliveries`
    )
    const accepted = list.body.find((d) => d.status === "accepted")!
    const res = await a.client.post<{ run_id: number | null }>(
      `/api/app/automations/${uuid}/webhook-deliveries/${accepted.id}/replay`
    )
    expect(res.status).toBe(200)
    expect(res.body.run_id).toBeTruthy()
  })

  it("is scoped to the workspace that owns the automation", async () => {
    const other = await b.client.get(`/api/app/automations/${uuid}/webhook-deliveries`)
    expect(other.status).toBe(404)

    const replay = await b.client.post(`/api/app/automations/${uuid}/webhook-deliveries/1/replay`)
    expect(replay.status).toBe(404)
  })

  it("renders the builder page with the webhook trigger configured", async () => {
    // The panel is client-rendered, but the page must at least load and ship
    // the automation's webhook state to the browser — and never the secret.
    const page = await a.client.get(`/app/automations/${uuid}/builder`)
    expect(page.status).toBe(200)
    expect(page.text).toContain(token)
    expect(page.text).not.toContain(SECRET)
  })

  it("needs a session", async () => {
    const res = await anon.get(`/api/app/automations/${uuid}/webhook-deliveries`)
    expect([401, 403]).toContain(res.status)
  })
})
