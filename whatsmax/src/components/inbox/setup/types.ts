export type ChatbotOption = {
  id: number
  name: string
}

export type ConnectedAccount = {
  id: number
  display_name: string
  status: string
  /** WhatsApp: phone number id of the linked channel account. */
  phone_number_id?: string | null
  /** Instagram / Messenger: the page (or IG account) id shown under the name. */
  page_id?: string | null
  /**
   * i18n key for the label in front of `page_id`. Defaults to the Page ID copy;
   * Telegram passes its own, because the value there is the bot's @handle.
   */
  identifier_label_key?: string
  /**
   * WeChat only: the callback URL and console Token the workspace must paste
   * into the Official Account console. WeChat has no API to register them, so
   * they stay visible on the card rather than only in the connect dialog.
   */
  webhook_url?: string | null
  verify_token?: string | null
  ai_chatbot_id: number | null
}

export type WhatsappPhoneNumberView = {
  id: number
  phone_number_id: string
  display_phone: string | null
  verified_name: string | null
  quality_rating: string | null
  name_status: string | null
  requested_verified_name: string | null
  account_mode: string | null
  code_verification_status: string | null
}

export type WabaView = {
  id: number
  waba_id: string
  status: string
  /** `meta_json.connected_via` — manual WABAs use a per-token webhook URL. */
  connected_via: "manual" | "embedded_signup"
  /** Per-WABA callback URL ({base}/api/webhooks/whatsapp/{token}); manual WABAs only. */
  webhook_url: string | null
  /** Decrypted verify token; only sent for manual WABAs. */
  webhook_verify_token: string | null
  phone_numbers: WhatsappPhoneNumberView[]
}

export type MetaConfig = {
  metaAppId: string | null
  metaConfigIdWhatsapp: string | null
  metaConfigIdSocial: string | null
}

/** Channels connected through the shared Meta `ConnectDialog`. Telegram has its own dialog. */
export type ChannelKey = "whatsapp" | "instagram" | "messenger"
