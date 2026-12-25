/** Client-safe channel + event name builders (no server-only imports). */

export const CHANNELS = {
  conversation: (uuid: string) => `private-conversation.${uuid}`,
  workspace: (id: number) => `private-workspace.${id}`,
  user: (id: number) => `private-user.${id}`,
  /** Who is viewing a conversation (Laravel: presence-conversation.{id}). */
  presence: (uuid: string) => `presence-conversation.${uuid}`,
  /** Laravel's numeric-id conversation channel — what the mobile app subscribes to. */
  laravelConversation: (id: number) => `private-conversation.${id}`,
}

export const EVENTS = {
  messageReceived: "message.received",
  messageSent: "message.sent",
  messageStatus: "message.status",
  conversationUpdated: "conversation.updated",
  notification: "notification",
  typing: "typing",
  /** Laravel-named events mirrored on the workspace channel (see lib/pusher.ts). */
  laravelMessageReceived: "MessageReceived",
  laravelMessageSent: "MessageSent",
  /**
   * QR-linked WhatsApp, all on the workspace channel. The QR payload is a live
   * credential, so it must never be published anywhere but a private channel.
   */
  whatsappQrQr: "whatsapp_qr.qr",
  whatsappQrStatus: "whatsapp_qr.status",
  whatsappQrVerifyProgress: "whatsapp_qr.verify_progress",
} as const
