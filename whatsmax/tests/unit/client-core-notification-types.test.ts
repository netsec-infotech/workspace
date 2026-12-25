import { describe, it, expect } from "vitest"
import {
  PREFERENCE_CHANNELS,
  PREFERENCE_EVENTS,
  canonicalType,
  describeNotification,
  preferenceAvailable,
} from "@/lib/notification-types"

/**
 * The notification catalogue shared by the sender, the bell, the toast and the
 * list page — Laravel's toArray()/toOneSignal() shapes and the preference grid
 * of Settings/Notifications.jsx.
 */
describe("notification-types", () => {
  it("offers exactly the five Laravel preference events and two channels", () => {
    expect([...PREFERENCE_EVENTS]).toEqual([
      "new_message",
      "mention",
      "campaign_completed",
      "automation_failed",
      "billing_failed",
    ])
    expect([...PREFERENCE_CHANNELS]).toEqual(["mail", "web_push"])
  })

  it("never offers email for new messages (too noisy)", () => {
    expect(preferenceAvailable("new_message", "mail")).toBe(false)
    expect(preferenceAvailable("new_message", "web_push")).toBe(true)
    expect(preferenceAvailable("mention", "mail")).toBe(true)
  })

  it("maps legacy port keys onto Laravel's type keys", () => {
    expect(canonicalType("handover")).toBe("conversation_handover")
    expect(canonicalType("workspace_export_ready")).toBe("data_export_ready")
    expect(canonicalType("mention")).toBe("mention")
    expect(canonicalType(undefined)).toBe("")
  })

  it("prefers explicit title/message and falls back to Laravel-shaped fields", () => {
    expect(describeNotification("new_message", { title: "Jane", message: "hi", url: "/app/inbox?c=x" })).toEqual({
      title: "Jane",
      body: "hi",
      url: "/app/inbox?c=x",
    })
    // Laravel NewMessageNotification::toArray shape
    expect(describeNotification("new_message", { contact_name: "Bob", snippet: "hello there" })).toEqual({
      title: "New message",
      body: "hello there",
      url: null,
    })
    expect(describeNotification("campaign_completed", { name: "Spring", sent: 10, failed: 2 })).toEqual({
      title: "Campaign completed",
      body: '"Spring" — Sent: 10, Failed: 2',
      url: null,
    })
    expect(describeNotification("automation_failed", { automation: "Welcome", error: "boom" }).body).toBe(
      '"Welcome" — boom'
    )
    expect(describeNotification("billing_failed", { amount: "9.00", currency: "USD", url: "/app/billing" })).toEqual({
      title: "Payment failed — action required",
      body: "9.00 USD could not be charged",
      url: "/app/billing",
    })
  })

  it("reads the type from data when the row type is a Laravel class name", () => {
    const copy = describeNotification(null, { type: "user_welcome", message: "Welcome to WhatsMax!" })
    expect(copy.title).toBe("Welcome")
    expect(copy.body).toBe("Welcome to WhatsMax!")
  })

  it("humanises unknown types instead of leaking the raw key", () => {
    expect(describeNotification("some_custom_event", {}).title).toBe("Some custom event")
    expect(describeNotification("data_export_ready", { download_url: "https://x/y" })).toEqual({
      title: "Export ready",
      body: "Your workspace data export is ready to download",
      url: "https://x/y",
    })
  })
})
