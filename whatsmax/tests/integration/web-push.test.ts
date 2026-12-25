import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Web Push subscriptions — parity with tests/Feature/Realtime/WebPushSubscribeTest
 * (subscribe persists, unsubscribe deletes, auth required) plus the cases the
 * port adds: the (user, endpoint) upsert, the VarChar(255) `ua` truncation, the
 * runtime VAPID key endpoint, and per-user isolation of subscription rows.
 */

let owner: TestTenant
let other: TestTenant

const endpoint = () => `https://fcm.googleapis.com/fcm/send/${uniq("ep")}`

beforeAll(async () => {
  owner = await createTenant("push-owner")
  other = await createTenant("push-other")
}, 90_000)

afterAll(async () => {
  await db.pushSubscription.deleteMany({ where: { user_id: { in: [owner.userId, other.userId] } } })
  await db.notificationPreference.deleteMany({
    where: { user_id: { in: [owner.userId, other.userId] } },
  })
  await owner?.destroy()
  await other?.destroy()
})

describe("web push subscriptions", () => {
  it("persists a subscription for the signed-in user", async () => {
    const ep = endpoint()
    const res = await owner.client.post<{ ok: boolean }>("/api/app/push/subscribe", {
      endpoint: ep,
      p256dh: "fake_p256dh_key",
      auth: "fake_auth_key",
      ua: "Mozilla/5.0",
    })

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const row = await db.pushSubscription.findFirst({ where: { user_id: owner.userId, endpoint: ep } })
    expect(row).not.toBeNull()
    expect(row?.p256dh_key).toBe("fake_p256dh_key")
    expect(row?.auth_key).toBe("fake_auth_key")
    expect(row?.ua).toBe("Mozilla/5.0")
  })

  it("refreshes the keys of an existing endpoint instead of adding a row", async () => {
    const ep = endpoint()
    const body = { endpoint: ep, p256dh: "first_key", auth: "first_auth", ua: "Mozilla/5.0" }

    expect((await owner.client.post("/api/app/push/subscribe", body)).status).toBe(200)
    expect(
      (
        await owner.client.post("/api/app/push/subscribe", {
          ...body,
          p256dh: "rotated_key",
          auth: "rotated_auth",
        })
      ).status
    ).toBe(200)

    const rows = await db.pushSubscription.findMany({ where: { user_id: owner.userId, endpoint: ep } })
    expect(rows).toHaveLength(1)
    expect(rows[0].p256dh_key).toBe("rotated_key")
    expect(rows[0].auth_key).toBe("rotated_auth")
  })

  it("truncates a user agent longer than the column instead of failing", async () => {
    const ep = endpoint()
    const res = await owner.client.post("/api/app/push/subscribe", {
      endpoint: ep,
      p256dh: "k",
      auth: "a",
      ua: "U".repeat(500),
    })

    expect(res.status).toBe(200)
    const row = await db.pushSubscription.findFirst({ where: { user_id: owner.userId, endpoint: ep } })
    expect(row?.ua).toHaveLength(255)
  })

  it("rejects a malformed subscription", async () => {
    const res = await owner.client.post("/api/app/push/subscribe", {
      endpoint: "not-a-url",
      p256dh: "k",
      auth: "a",
    })
    expect(res.status).toBe(422)
  })

  it("deletes the subscription on unsubscribe", async () => {
    const ep = endpoint()
    await db.pushSubscription.create({
      data: { user_id: owner.userId, endpoint: ep, p256dh_key: "k", auth_key: "a" },
    })

    const res = await owner.client.post<{ ok: boolean }>("/api/app/push/unsubscribe", { endpoint: ep })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const row = await db.pushSubscription.findFirst({ where: { user_id: owner.userId, endpoint: ep } })
    expect(row).toBeNull()
  })

  it("never lets one user unsubscribe another user's endpoint", async () => {
    const ep = endpoint()
    await db.pushSubscription.create({
      data: { user_id: owner.userId, endpoint: ep, p256dh_key: "k", auth_key: "a" },
    })

    const res = await other.client.post("/api/app/push/unsubscribe", { endpoint: ep })
    expect(res.status).toBe(200) // idempotent for the caller…

    // …but the owner's row is untouched.
    const row = await db.pushSubscription.findFirst({ where: { user_id: owner.userId, endpoint: ep } })
    expect(row).not.toBeNull()
  })

  it("keeps the same endpoint separate per user", async () => {
    const ep = endpoint()
    const body = { endpoint: ep, p256dh: "k", auth: "a" }

    expect((await owner.client.post("/api/app/push/subscribe", body)).status).toBe(200)
    expect((await other.client.post("/api/app/push/subscribe", body)).status).toBe(200)

    const rows = await db.pushSubscription.findMany({ where: { endpoint: ep } })
    expect(rows.map((r) => r.user_id).sort()).toEqual([owner.userId, other.userId].sort())
  })

  it("serves the public VAPID key and never the private one", async () => {
    const res = await owner.client.get<{ publicKey: string; enabled: boolean }>(
      "/api/app/push/vapid-key"
    )

    expect(res.status).toBe(200)
    expect(typeof res.body.publicKey).toBe("string")
    expect(res.body.enabled).toBe(res.body.publicKey !== "")
    expect(res.text).not.toContain("private")

    const stored = await db.systemSetting.findUnique({ where: { key: "webpush.vapid_private_key" } })
    if (stored?.value) expect(res.text).not.toContain(stored.value)
  })

  it("requires authentication on every push endpoint", async () => {
    const guest = new Client()

    const subscribe = await guest.post("/api/app/push/subscribe", {
      endpoint: endpoint(),
      p256dh: "k",
      auth: "a",
    })
    const unsubscribe = await guest.post("/api/app/push/unsubscribe", { endpoint: endpoint() })
    const key = await guest.get("/api/app/push/vapid-key")

    expect(subscribe.status).toBe(401)
    expect(unsubscribe.status).toBe(401)
    expect(key.status).toBe(401)
  })

  it("records the web_push preference the browser toggle writes", async () => {
    const off = await owner.client.post("/api/app/notifications/preferences", {
      preferences: [{ event: "new_message", channel: "web_push", enabled: false }],
    })
    expect(off.status).toBe(200)

    let pref = await db.notificationPreference.findFirst({
      where: { user_id: owner.userId, event: "new_message", channel: "web_push" },
    })
    expect(pref?.enabled).toBe(false)

    const on = await owner.client.post("/api/app/notifications/preferences", {
      preferences: [{ event: "new_message", channel: "web_push", enabled: true }],
    })
    expect(on.status).toBe(200)

    pref = await db.notificationPreference.findFirst({
      where: { user_id: owner.userId, event: "new_message", channel: "web_push" },
    })
    expect(pref?.enabled).toBe(true)
  })
})
