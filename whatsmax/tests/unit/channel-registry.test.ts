import { describe, it, expect } from "vitest"
import {
  ChannelAccountChannel,
  CampaignChannel,
  type Prisma,
} from "@prisma/client"
import {
  CHANNELS,
  CHANNEL_KEYS,
  channelCap,
  channelBrand,
  inboxChannels,
  setupChannels,
  campaignChannels,
  resolveRecipientAddress,
  externalThreadFor,
} from "@/modules/inbox/services/channel-registry"

/**
 * The registry is the single source of truth for per-channel behaviour, so the
 * thing most worth testing is that it cannot drift from the database. If someone
 * adds a Prisma enum value without a registry entry, every capability lookup for
 * that channel silently returns null and the channel behaves like "unknown"
 * (no window rule, no opt-in filter, no label) — these tests fail instead.
 */
describe("channel registry ↔ Prisma enum parity", () => {
  it("has an entry for every ChannelAccountChannel value", () => {
    for (const value of Object.values(ChannelAccountChannel)) {
      expect(CHANNELS[value as keyof typeof CHANNELS], `missing registry entry: ${value}`).toBeDefined()
    }
  })

  it("has no entry that is not a ChannelAccountChannel value", () => {
    const enumValues = new Set<string>(Object.values(ChannelAccountChannel))
    for (const key of CHANNEL_KEYS) {
      expect(enumValues.has(key), `registry key not in Prisma enum: ${key}`).toBe(true)
    }
  })

  /**
   * Channels whose Prisma enum value exists but whose campaign path is not
   * built yet, so they are deliberately not offered in the wizard. Anything
   * added to CampaignChannel must be either campaign-capable or listed here —
   * that is what stops a new channel from being silently unreachable.
   */
  const PENDING_CAMPAIGN_CHANNELS = new Set<string>(["whatsapp_qr"])

  it("accounts for every CampaignChannel value as either capable or explicitly pending", () => {
    const enumValues = [...Object.values(CampaignChannel)].sort()
    const covered = [
      ...campaignChannels().map((c) => c.key as string),
      ...PENDING_CAMPAIGN_CHANNELS,
    ].sort()
    expect(covered).toEqual(enumValues)
  })

  it("never marks a channel campaign-capable that the database cannot store", () => {
    const enumValues = new Set<string>(Object.values(CampaignChannel))
    for (const cap of campaignChannels()) {
      expect(enumValues.has(cap.key), `not a CampaignChannel value: ${cap.key}`).toBe(true)
    }
  })

  it("keys every entry to its own map key", () => {
    for (const key of CHANNEL_KEYS) expect(CHANNELS[key].key).toBe(key)
  })
})

describe("capability invariants", () => {
  it("only gives a session window to channels that also support templates", () => {
    // The 24h window is only escapable via an approved template — a channel with
    // the window but no templates would be permanently unreachable once it closes.
    for (const cap of Object.values(CHANNELS)) {
      if (cap.requiresSessionWindow) expect(cap.supportsTemplates, cap.key).toBe(true)
    }
  })

  it("gives every campaign-capable channel an opt-in column", () => {
    for (const cap of campaignChannels()) expect(cap.optInField, cap.key).not.toBeNull()
  })

  it("names an opt-in column that exists on Contact", () => {
    // Compile-time-checked against Prisma's generated where input; the runtime
    // assertion catches a typo'd literal that was widened to string somewhere.
    const valid = new Set(["opt_in_whatsapp", "opt_in_sms", "opt_in_email"])
    for (const cap of Object.values(CHANNELS)) {
      if (cap.optInField) {
        expect(valid.has(cap.optInField), cap.key).toBe(true)
        const where: Prisma.ContactWhereInput = { [cap.optInField]: true }
        expect(where).toBeTruthy()
      }
    }
  })

  it("keeps SMS and email out of Channel Setup", () => {
    // They reach the inbox but are configured on their own settings pages
    // (SMS gateways / email server), not by connecting an account here.
    const keys = setupChannels().map((c) => c.key)
    expect(keys).not.toContain("sms")
    expect(keys).not.toContain("email")
  })

  it("lets a channel be connectable before it is inbox-capable", () => {
    // Ordering matters: you link a number first, and only then can messages
    // arrive on it. whatsapp_qr sits in exactly that state until the inbound
    // path ships, so connectable-implies-inbox-capable would be wrong.
    const pendingInbox = setupChannels().filter((c) => !c.inboxCapable)
    for (const cap of pendingInbox) expect(cap.setupConnectable, cap.key).toBe(true)
  })

  it("gives every channel a distinct brand and a colour", () => {
    const brands = Object.values(CHANNELS).map((c) => c.brand)
    expect(new Set(brands).size).toBe(brands.length)
    for (const cap of Object.values(CHANNELS)) expect(cap.color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it("keeps unofficial channels out of the UI until their paths are built", () => {
    // An unofficial channel is brokered through the gateway; offering it in the
    // inbox or the wizard before that path exists would produce sends that
    // silently fail.
    for (const cap of Object.values(CHANNELS)) {
      if (cap.unofficial) expect(cap.brokered, cap.key).toBe(true)
    }
  })

  it("never asks for a provider media upload on a brokered channel", () => {
    // Graph-style pre-upload is a Cloud API concept; a brokered channel sends
    // raw bytes through its own socket.
    for (const cap of Object.values(CHANNELS)) {
      if (cap.brokered) expect(cap.mediaNeedsProviderUpload, cap.key).toBe(false)
    }
  })

  it("only exposes inbox-capable channels in the inbox filter", () => {
    for (const cap of inboxChannels()) expect(cap.inboxCapable, cap.key).toBe(true)
    expect(inboxChannels().some((c) => c.key === "whatsapp_qr")).toBe(false)
  })
})

describe("resolveRecipientAddress", () => {
  const conversation = { external_thread_id: "PSID-123" }
  const contact = { phone_e164: "+8801700000000", email: "a@b.com" }

  it("uses the contact phone for phone-addressed channels", () => {
    expect(resolveRecipientAddress("whatsapp", conversation, contact)).toBe("+8801700000000")
    expect(resolveRecipientAddress("sms", conversation, contact)).toBe("+8801700000000")
  })

  it("uses the thread id for thread-addressed channels", () => {
    expect(resolveRecipientAddress("messenger", conversation, contact)).toBe("PSID-123")
    expect(resolveRecipientAddress("instagram", conversation, contact)).toBe("PSID-123")
  })

  it("uses the contact email for email", () => {
    expect(resolveRecipientAddress("email", conversation, contact)).toBe("a@b.com")
  })

  it("falls back to the thread id for an unknown channel", () => {
    // Matches the pre-registry behaviour of the ternaries this replaced.
    expect(resolveRecipientAddress("carrier-pigeon", conversation, contact)).toBe("PSID-123")
  })

  it("returns an empty string rather than throwing on missing data", () => {
    expect(resolveRecipientAddress("whatsapp", null, { phone_e164: null })).toBe("")
    expect(resolveRecipientAddress("messenger", { external_thread_id: null }, null)).toBe("")
  })
})

describe("externalThreadFor", () => {
  it("returns the address a campaign send must thread on", () => {
    expect(externalThreadFor("whatsapp", { phone_e164: "+1555" })).toBe("+1555")
    expect(externalThreadFor("email", { email: "a@b.com" })).toBe("a@b.com")
  })

  it("returns null when the channel threads on something the contact does not carry", () => {
    expect(externalThreadFor("messenger", { phone_e164: "+1555" })).toBeNull()
    expect(externalThreadFor("unknown", { phone_e164: "+1555" })).toBeNull()
  })
})

describe("lookup helpers", () => {
  it("returns null for unknown, empty and nullish channels", () => {
    expect(channelCap("nope")).toBeNull()
    expect(channelCap("")).toBeNull()
    expect(channelCap(null)).toBeNull()
    expect(channelCap(undefined)).toBeNull()
  })

  it("falls back to the raw key when branding an unknown channel", () => {
    expect(channelBrand("whatsapp")).toBe("WhatsApp")
    expect(channelBrand("nope")).toBe("nope")
  })
})
