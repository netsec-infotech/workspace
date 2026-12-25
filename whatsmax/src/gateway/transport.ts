/**
 * The WhatsApp transport seam.
 *
 * ⚠️ `transport-scripted.ts` is NOT a mock and not a test double injected by a
 * framework. It is a second real implementation of this interface, selected by
 * `WHATSAPP_QR_TRANSPORT`, in exactly the same way `storage-manager.ts` selects
 * a local-disk backend instead of S3. It ships in production code because the
 * alternative — mocking `baileys` — is banned in this codebase and would test
 * nothing but the mock.
 *
 * It exists because the parts of this channel worth testing (dedupe, contact
 * upsert, conversation threading, status transitions, pacing, the bridge) are
 * all downstream of the socket, and none of them can be reached in a test that
 * requires a real phone to scan a QR code.
 */

export type TransportEvent =
  /** A QR string to display. */
  | "qr"
  /** Pairing code issued for the phone-number flow. */
  | "pairing-code"
  /** Socket opened; payload carries the linked-device identity. */
  | "open"
  /** Socket closed; payload carries the status code to branch on. */
  | "close"
  /** Credentials changed and must be persisted. */
  | "creds"
  /** One or more inbound messages. */
  | "messages"
  /** Delivery/read receipts. */
  | "receipts"

export interface TransportOpenPayload {
  jid: string
  lid?: string | null
  pushName?: string | null
  platform?: string | null
}

export interface TransportClosePayload {
  /** Boom status code, or null when the socket died without one. */
  statusCode: number | null
  message?: string | null
}

export interface TransportMessage {
  /** Provider message id — the dedupe key. */
  id: string
  /** Sender/thread jid, already normalized. */
  remoteJid: string
  fromMe: boolean
  pushName?: string | null
  /** Unix seconds. */
  timestamp: number
  /** Normalized message type matching the app's MessageType enum. */
  type: string
  /** Best-effort plain text for keyword matching and previews. */
  text: string | null
  /** Normalized payload — never the raw protobuf (Longs and binary break JSON columns). */
  payload: Record<string, unknown>
  /** Present when the message carries downloadable media. */
  media?: {
    mimetype: string | null
    filename: string | null
    /** Opaque handle the transport understands; passed back to downloadMedia. */
    ref: unknown
  } | null
}

export interface TransportReceipt {
  id: string
  remoteJid: string
  /** Baileys status enum: 1 SERVER_ACK, 2 DELIVERY_ACK, 3 READ, 4 PLAYED. */
  status: number | null
  error?: string | null
}

export interface TransportSendResult {
  id: string
}

export interface TransportMediaResult {
  buffer: Buffer
  mimetype: string
  filename: string
}

export interface WaTransport {
  /** Open the socket. Resolves once connecting has begun, not once open. */
  start(): Promise<void>
  /** Close the socket WITHOUT unlinking the device. */
  end(): Promise<void>
  /** Unlink this device from the user's phone. Irreversible without a re-scan. */
  logout(): Promise<void>
  /** Request an 8-character pairing code for `phoneDigits`. */
  requestPairingCode(phoneDigits: string): Promise<string>

  sendMessage(jid: string, content: unknown): Promise<TransportSendResult>
  sendPresence(jid: string, kind: "composing" | "paused"): Promise<void>
  /** Mark messages read, so the customer sees blue ticks. */
  readMessages(jid: string, ids: string[]): Promise<void>
  /** Existence check. Returns one entry per input jid that exists. */
  onWhatsApp(jids: string[]): Promise<{ jid: string; exists: boolean; isBusiness?: boolean }[]>
  downloadMedia(ref: unknown): Promise<TransportMediaResult | null>

  on(event: "qr", cb: (qr: string) => void): void
  on(event: "pairing-code", cb: (code: string) => void): void
  on(event: "open", cb: (payload: TransportOpenPayload) => void): void
  on(event: "close", cb: (payload: TransportClosePayload) => void): void
  on(event: "creds", cb: () => void): void
  on(event: "messages", cb: (messages: TransportMessage[]) => void): void
  on(event: "receipts", cb: (receipts: TransportReceipt[]) => void): void
}

export interface TransportDeps {
  channelAccountId: number
  sessionId: number
  /** Logger the implementation should use; keeps Baileys' frame spam out of stdout. */
  logLevel: string
  browser: [string, string, string]
}
