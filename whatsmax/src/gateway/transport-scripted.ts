/**
 * The scripted transport.
 *
 * ⚠️ READ THIS BEFORE CALLING IT A MOCK.
 *
 * This is a second real implementation of `WaTransport`, selected at runtime by
 * `WHATSAPP_QR_TRANSPORT=scripted`, exactly the way `storage-manager.ts`
 * selects a local-disk backend instead of S3. It is not a test double injected
 * by a framework, it is not built with a mocking library, and nothing about it
 * is patched into the code under test.
 *
 * It exists because everything worth testing in this channel — webhook dedupe,
 * contact upsert, conversation threading, media re-hosting, status transitions,
 * pacing, the web↔gateway bridge — sits downstream of the socket, and none of it
 * can be reached in a test that would otherwise need a human to scan a QR code
 * with a real phone. What it deliberately does NOT test is the Noise handshake,
 * libsignal, protobuf decoding or WhatsApp's own acceptance rules; those are
 * covered by the library's tests and by the manual QA checklist.
 *
 * Behaviour is deterministic:
 *  - `start()` emits a QR, then opens after a short delay
 *  - sends are echoed back as delivery receipts
 *  - `onWhatsApp` says a number exists iff its last digit is even
 *  - `pushInbound()` lets a test inject an inbound message
 */

import { randomUUID } from "node:crypto"
import { jidToPhone, normalizeJid } from "@/modules/whatsapp-qr/services/jid"
import type {
  TransportClosePayload,
  TransportMediaResult,
  TransportMessage,
  TransportOpenPayload,
  TransportReceipt,
  TransportSendResult,
  WaTransport,
} from "./transport"

type Handler = (payload: never) => void

export interface ScriptedOptions {
  /** Phone the fake device reports once open. */
  phone?: string
  /** Delay before `open` fires. 0 keeps tests fast. */
  openDelayMs?: number
  /** Emit a QR before opening. */
  emitQr?: boolean
  /** Never open — used to exercise the bridge timeout path. */
  stall?: boolean
  /** Fail every send with this message. */
  failSendsWith?: string
}

export interface ScriptedTransport extends WaTransport {
  /** Inject an inbound message, as if the customer had sent one. */
  pushInbound(message: Partial<TransportMessage> & { text?: string | null }): void
  /** Inject a receipt for a previously sent message. */
  pushReceipt(receipt: TransportReceipt): void
  /** Force a disconnect with a given status code. */
  pushClose(statusCode: number | null): void
  /** Every jid this transport was asked to send to, in order. */
  readonly sent: { jid: string; content: unknown; id: string }[]
}

/** Registry so a test can reach the transport the session manager built. */
const registry = new Map<number, ScriptedTransport>()

export function getScriptedTransport(channelAccountId: number): ScriptedTransport | undefined {
  return registry.get(channelAccountId)
}

export function clearScriptedTransports(): void {
  registry.clear()
}

export function createScriptedTransport(
  channelAccountId: number,
  options: ScriptedOptions = {}
): ScriptedTransport {
  const handlers = new Map<string, Handler[]>()
  const sent: { jid: string; content: unknown; id: string }[] = []
  let open = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const emit = (event: string, payload: unknown): void => {
    for (const handler of handlers.get(event) ?? []) {
      ;(handler as (p: unknown) => void)(payload)
    }
  }

  const phone = options.phone ?? "+10000000000"
  const selfJid = `${phone.replace(/\D/g, "")}@s.whatsapp.net`

  const transport: ScriptedTransport = {
    get sent() {
      return sent
    },

    async start() {
      if (options.stall) return
      if (options.emitQr !== false) {
        emit("qr", `scripted-qr-${randomUUID()}`)
      }
      timer = setTimeout(() => {
        open = true
        const payload: TransportOpenPayload = {
          jid: selfJid,
          lid: null,
          pushName: "Scripted Device",
          platform: "scripted",
        }
        emit("open", payload)
      }, options.openDelayMs ?? 5)
    },

    async end() {
      if (timer) clearTimeout(timer)
      timer = null
      open = false
    },

    async logout() {
      if (timer) clearTimeout(timer)
      timer = null
      open = false
      const payload: TransportClosePayload = { statusCode: 401, message: "scripted logout" }
      emit("close", payload)
    },

    async requestPairingCode() {
      return "SCRPT123"
    },

    async sendMessage(jid: string, content: unknown): Promise<TransportSendResult> {
      if (options.failSendsWith) throw new Error(options.failSendsWith)
      if (options.stall) {
        // Never resolves within a test's patience — exercises GatewayTimeoutError.
        await new Promise((resolve) => setTimeout(resolve, 120_000))
      }
      if (!open) throw new Error("Socket is not connected.")

      const id = `SCRIPTED${randomUUID().replace(/-/g, "").slice(0, 24).toUpperCase()}`
      sent.push({ jid: normalizeJid(jid), content, id })

      // Echo a delivery receipt the way a real device eventually would.
      setTimeout(() => {
        emit("receipts", [
          { id, remoteJid: normalizeJid(jid), status: 3, error: null },
        ] satisfies TransportReceipt[])
      }, 1)

      return { id }
    },

    async sendPresence() {
      /* presence is cosmetic */
    },

    async readMessages() {
      /* no-op */
    },

    async onWhatsApp(jids: string[]) {
      // Deterministic rule so tests can assert both outcomes without a network:
      // a number is "on WhatsApp" iff its final digit is even.
      return jids.map((jid) => {
        const normalized = normalizeJid(jid)
        const digits = normalized.replace(/\D/g, "")
        const last = Number(digits.slice(-1))
        return {
          jid: normalized,
          exists: Number.isFinite(last) && last % 2 === 0,
          isBusiness: false,
        }
      })
    },

    async downloadMedia(ref: unknown): Promise<TransportMediaResult | null> {
      const descriptor = ref as { mimetype?: string; filename?: string; bytes?: string } | null
      if (!descriptor) return null
      return {
        buffer: Buffer.from(descriptor.bytes ?? "scripted-media-bytes", "utf8"),
        mimetype: descriptor.mimetype ?? "text/plain",
        filename: descriptor.filename ?? "scripted.txt",
      }
    },

    on(event: string, cb: Handler) {
      const list = handlers.get(event) ?? []
      list.push(cb)
      handlers.set(event, list)
    },

    pushInbound(message) {
      const remoteJid = normalizeJid(message.remoteJid ?? "8801700000001@s.whatsapp.net")
      const id = message.id ?? `SCRIPTEDIN${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`
      const text = message.text ?? "hello"
      const full: TransportMessage = {
        id,
        remoteJid,
        fromMe: message.fromMe ?? false,
        pushName: message.pushName ?? "Scripted Contact",
        timestamp: message.timestamp ?? Math.floor(Date.now() / 1000),
        type: message.type ?? "text",
        text,
        payload: message.payload ?? {
          source: "baileys",
          message_kind: "conversation",
          key: { id, remote_jid: remoteJid, from_me: false, participant: null },
          push_name: message.pushName ?? "Scripted Contact",
          text,
          phone: jidToPhone(remoteJid),
        },
        media: message.media ?? null,
      }
      emit("messages", [full])
    },

    pushReceipt(receipt) {
      emit("receipts", [receipt])
    },

    pushClose(statusCode) {
      open = false
      emit("close", { statusCode, message: "scripted close" } satisfies TransportClosePayload)
    },
  }

  registry.set(channelAccountId, transport)
  return transport
}
