/**
 * Channel capability registry — the single description of what each messaging
 * channel can do. Port of the Laravel `ChannelManager` registry idea, widened:
 * Laravel only mapped channel → driver class, this also carries the behavioural
 * flags that were previously spread across a dozen `channel === "whatsapp"`
 * checks in services, routes and components.
 *
 * Before this file, adding a channel meant finding every hardcoded list
 * (`ALL_CHANNELS`, `CHANNEL_LABELS`, the zod enums, the campaign picker, the
 * `to`-resolution ternaries, the 24h-window guards) and hoping none were missed.
 * Now they all read from `CHANNELS`, and `channel-registry.test.ts` fails if a
 * Prisma enum value has no entry here or vice versa.
 *
 * IMPORTANT: this module must stay **client-safe** — no `@/lib/db`, no
 * `server-only`, no `@prisma/client` runtime import. Client components import it
 * for labels, icons and capability gating.
 */

/** Every channel a ChannelAccount / Message can belong to. Mirrors the Prisma `ChannelAccountChannel` enum. */
export type ChannelKey =
  | "whatsapp"
  | "whatsapp_qr"
  | "instagram"
  | "messenger"
  | "telegram"
  | "wechat"
  | "sms"
  | "email"

/** The subset selectable as a campaign channel. Mirrors the Prisma `CampaignChannel` enum. */
export type CampaignChannelKey = Extract<ChannelKey, "whatsapp" | "whatsapp_qr" | "sms" | "email">

export interface ChannelCapabilities {
  key: ChannelKey
  /** i18n key for the display label — must resolve in `src/i18n/locales/en.json`. */
  labelKey: string
  /** Untranslated brand name, used where the UI shows a raw brand string. */
  brand: string
  /** Brand colour (hex) for icons and chips. */
  color: string
  /** Which glyph `ChannelBrandIcon` renders. */
  icon: "whatsapp" | "messenger" | "instagram" | "telegram" | "wechat" | "mail" | "message"

  /** The 24-hour customer-service window applies (Meta Cloud API rule). */
  requiresSessionWindow: boolean
  /** Pre-approved message templates exist and can be sent. */
  supportsTemplates: boolean
  supportsMedia: boolean
  /** Media must be uploaded to the provider first and sent by id (Meta Graph), rather than by URL/buffer. */
  mediaNeedsProviderUpload: boolean
  supportsGroups: boolean
  /** Renders WhatsApp-style inline markup (`*bold*`); other channels show it literally. */
  supportsTextFormatting: boolean

  /** Where the outbound recipient address comes from. */
  addressField: "phone_e164" | "external_thread_id" | "email"

  /** Appears in the inbox channel filter. */
  inboxCapable: boolean
  /**
   * Connectable from the Channel Setup page. Narrower than `inboxCapable`:
   * SMS and email reach the inbox but are configured under their own settings
   * pages (SMS gateways / email server), not through Channel Setup.
   */
  setupConnectable: boolean
  /** Selectable as a campaign channel. */
  campaignCapable: boolean
  /** The Contact opt-in column that gates campaign delivery. */
  optInField: "opt_in_whatsapp" | "opt_in_sms" | "opt_in_email" | null

  /** Unofficial transport — show the risk banner and apply anti-ban pacing. */
  unofficial: boolean
  /** Sends are brokered through a separate process rather than made in-process. */
  brokered: boolean
}

export const CHANNELS: Record<ChannelKey, ChannelCapabilities> = {
  whatsapp: {
    key: "whatsapp",
    labelKey: "channels.whatsapp",
    brand: "WhatsApp",
    color: "#25D366",
    icon: "whatsapp",
    requiresSessionWindow: true,
    supportsTemplates: true,
    supportsMedia: true,
    mediaNeedsProviderUpload: true,
    supportsGroups: false,
    supportsTextFormatting: true,
    addressField: "phone_e164",
    inboxCapable: true,
    setupConnectable: true,
    campaignCapable: true,
    optInField: "opt_in_whatsapp",
    unofficial: false,
    brokered: false,
  },
  /**
   * QR-linked WhatsApp via Baileys. Differs from the Cloud API channel in every
   * way that matters: no Meta onboarding, no approved templates, no 24-hour
   * customer-service window, media sent as raw bytes rather than a Graph
   * media_id, and groups are reachable. In exchange it is unofficial, so it
   * carries real ban risk and every send is paced by the gateway.
   *
   * `inboxCapable` / `campaignCapable` stay false until the inbound (Phase 4)
   * and campaign (Phase 6) paths exist — the channel is invisible in the UI
   * until it can actually do the thing the UI would offer.
   */
  whatsapp_qr: {
    key: "whatsapp_qr",
    labelKey: "channels.whatsapp_qr",
    brand: "WhatsApp QR",
    color: "#128C7E",
    icon: "whatsapp",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: false,
    supportsGroups: true,
    supportsTextFormatting: true,
    addressField: "phone_e164",
    inboxCapable: false,
    setupConnectable: true,
    campaignCapable: false,
    optInField: "opt_in_whatsapp",
    unofficial: true,
    brokered: true,
  },
  instagram: {
    key: "instagram",
    labelKey: "channels.instagram",
    brand: "Instagram",
    color: "#E4405F",
    icon: "instagram",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: false,
    supportsGroups: false,
    supportsTextFormatting: false,
    addressField: "external_thread_id",
    inboxCapable: true,
    setupConnectable: true,
    campaignCapable: false,
    optInField: null,
    unofficial: false,
    brokered: false,
  },
  messenger: {
    key: "messenger",
    labelKey: "channels.messenger",
    brand: "Messenger",
    color: "#0084FF",
    icon: "messenger",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: false,
    supportsGroups: false,
    supportsTextFormatting: false,
    addressField: "external_thread_id",
    inboxCapable: true,
    setupConnectable: true,
    campaignCapable: false,
    optInField: null,
    unofficial: false,
    brokered: false,
  },
  /**
   * Telegram Bot API. Connected with a bot token from @BotFather, so there is
   * no OAuth dance and no app review — but a bot can only reply inside a chat
   * the user opened, which is why it is inbox-capable and not campaign-capable.
   *
   * `addressField` is the thread id: Telegram addresses a send by `chat.id`,
   * which telegram-inbound stores as `Conversation.external_thread_id`. Media
   * goes out by URL or raw multipart (no Graph-style pre-upload), and groups
   * are reachable because a bot can be added to one.
   */
  telegram: {
    key: "telegram",
    labelKey: "channels.telegram",
    brand: "Telegram",
    color: "#26A5E4",
    icon: "telegram",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: false,
    supportsGroups: true,
    supportsTextFormatting: false,
    addressField: "external_thread_id",
    inboxCapable: true,
    setupConnectable: true,
    campaignCapable: false,
    optInField: null,
    unofficial: false,
    brokered: false,
  },
  /**
   * WeChat Official Account (公众号) via the Message + Customer Service APIs.
   * Connected with an AppID / AppSecret pair from the OA admin console, so like
   * Telegram there is no OAuth dance — but unlike Telegram there IS a reply
   * window: the customer-service API only answers a user who has written in the
   * last 48 hours, which is why it is inbox-capable and not campaign-capable.
   *
   * `requiresSessionWindow` stays false even so. That flag means specifically
   * "the Meta 24-hour rule, escapable with an approved template", and it drives
   * the template picker and the window banner; WeChat's 48-hour rule has no
   * template escape hatch, so the wechat driver enforces it at send time and
   * fails the message with an actionable error instead.
   *
   * `addressField` is the thread id: a WeChat send is addressed by the user's
   * OpenID, which wechat-inbound stores as `Conversation.external_thread_id`.
   * Media must be uploaded to WeChat first and sent by `media_id`, the same
   * Graph-style pre-upload the Cloud API needs.
   */
  wechat: {
    key: "wechat",
    labelKey: "channels.wechat",
    brand: "WeChat",
    color: "#07C160",
    icon: "wechat",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: true,
    supportsGroups: false,
    supportsTextFormatting: false,
    addressField: "external_thread_id",
    inboxCapable: true,
    setupConnectable: true,
    campaignCapable: false,
    optInField: null,
    unofficial: false,
    brokered: false,
  },
  sms: {
    key: "sms",
    labelKey: "channels.sms",
    brand: "SMS",
    color: "#6366f1",
    icon: "message",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: false,
    mediaNeedsProviderUpload: false,
    supportsGroups: false,
    supportsTextFormatting: false,
    addressField: "phone_e164",
    inboxCapable: true,
    setupConnectable: false,
    campaignCapable: true,
    optInField: "opt_in_sms",
    unofficial: false,
    brokered: false,
  },
  email: {
    key: "email",
    labelKey: "channels.email",
    brand: "Email",
    color: "#64748b",
    icon: "mail",
    requiresSessionWindow: false,
    supportsTemplates: false,
    supportsMedia: true,
    mediaNeedsProviderUpload: false,
    supportsGroups: false,
    supportsTextFormatting: false,
    addressField: "email",
    inboxCapable: true,
    setupConnectable: false,
    campaignCapable: true,
    optInField: "opt_in_email",
    unofficial: false,
    brokered: false,
  },
}

/** Every channel key, in display order. */
export const CHANNEL_KEYS = Object.keys(CHANNELS) as [ChannelKey, ...ChannelKey[]]

/** Capabilities for a channel, or null when the string is not a known channel. */
export function channelCap(channel: string | null | undefined): ChannelCapabilities | null {
  if (!channel) return null
  return CHANNELS[channel as ChannelKey] ?? null
}

/** Channels that appear in the inbox channel filter. */
export function inboxChannels(): ChannelCapabilities[] {
  return CHANNEL_KEYS.map((k) => CHANNELS[k]).filter((c) => c.inboxCapable)
}

/** Channels connectable from the Channel Setup page. */
export function setupChannels(): ChannelCapabilities[] {
  return CHANNEL_KEYS.map((k) => CHANNELS[k]).filter((c) => c.setupConnectable)
}

/** Channels selectable as a campaign channel. */
export function campaignChannels(): ChannelCapabilities[] {
  return CHANNEL_KEYS.map((k) => CHANNELS[k]).filter((c) => c.campaignCapable)
}

/** Brand name for a channel; falls back to the raw key so unknown values still render. */
export function channelBrand(channel: string): string {
  return channelCap(channel)?.brand ?? channel
}

/**
 * The outbound recipient address for a conversation. Replaces the copies of
 * `channel === "whatsapp" ? contact.phone_e164 : conversation.external_thread_id`
 * that used to live at every `getDriver().send()` call site.
 */
export function resolveRecipientAddress(
  channel: string,
  conversation: { external_thread_id?: string | null } | null | undefined,
  contact: { phone_e164?: string | null; email?: string | null } | null | undefined
): string {
  const cap = channelCap(channel)
  switch (cap?.addressField) {
    case "phone_e164":
      return contact?.phone_e164 ?? ""
    case "email":
      return contact?.email ?? ""
    case "external_thread_id":
      return conversation?.external_thread_id ?? ""
    default:
      // Unknown channel — keep the historical fallback rather than throwing here;
      // getDriver() is the place that rejects unknown channels.
      return conversation?.external_thread_id ?? ""
  }
}

/**
 * The `external_thread_id` a channel uses to identify a thread with a contact.
 * Campaign inbox-mirroring and inbound handlers must agree on this, or the same
 * customer ends up with two conversations.
 */
export function externalThreadFor(
  channel: string,
  contact: { phone_e164?: string | null; email?: string | null } | null | undefined
): string | null {
  const cap = channelCap(channel)
  switch (cap?.addressField) {
    case "phone_e164":
      return contact?.phone_e164 ?? null
    case "email":
      return contact?.email ?? null
    default:
      return null
  }
}
