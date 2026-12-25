/** Shapes shared by the QR-linked WhatsApp setup components. */

export type QrSessionStatus =
  | "connecting"
  | "qr_pending"
  | "pairing_pending"
  | "open"
  | "closed"
  | "logged_out"
  | "banned"
  | "error"

export type QrSessionView = {
  status: QrSessionStatus
  phone_e164: string | null
  push_name: string | null
  platform: string | null
  wa_jid: string | null
  connected_at: string | Date | null
  last_seen_at: string | Date | null
  disconnect_reason: string | null
  last_error: string | null
  consented_at: string | Date | null
  qr_expires_at: string | Date | null
  qr_attempts: number
  /** False when no gateway process has heartbeated recently. */
  gateway_alive: boolean
}

export type QrAccountView = {
  id: number
  display_name: string
  status: string
  session: QrSessionView | null
}

/** Response of GET /api/app/whatsapp-qr/accounts/:id/state. */
export type QrConnectState = {
  id: number
  display_name: string
  account_status: string
  status: QrSessionStatus
  qr: string | null
  qr_expires_at: string | null
  qr_attempts: number
  qr_max_attempts: number
  pairing_code: string | null
  phone_e164: string | null
  push_name: string | null
  platform: string | null
  connected_at: string | null
  last_seen_at: string | null
  disconnect_reason: string | null
  last_error: string | null
  consented_at: string | null
  gateway_alive: boolean
  demo: boolean
}
