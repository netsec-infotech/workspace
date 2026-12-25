/**
 * The production transport: a real Baileys multi-device socket.
 *
 * This is the only file in the repo that talks to the WhatsApp protocol. It
 * translates Baileys' event surface into the narrow `WaTransport` contract and
 * normalizes every message before it leaves, so nothing downstream ever handles
 * a protobuf.
 */

import { Boom } from "@hapi/boom"
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  makeCacheableSignalKeyStore,
  type AuthenticationState,
  type WASocket,
  type proto,
} from "baileys"
import pino, { type Logger } from "pino"
import { tryRedis } from "@/lib/redis"
import { BAILEYS_VERSION_KEY, MEDIA_MAX_BYTES } from "@/modules/whatsapp-qr/constants"
import {
  buildNormalizedPayload,
  extractBaileysBody,
  extractMediaDescriptor,
  mapBaileysType,
  toNumber,
} from "@/modules/whatsapp-qr/services/inbound-mapping"
import { normalizeJid } from "@/modules/whatsapp-qr/services/jid"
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

/** Cache the protocol version for 6h — a restart storm must not hammer the endpoint. */
const VERSION_CACHE_MS = 6 * 60 * 60 * 1000

interface CachedVersion {
  version: [number, number, number]
  fetchedAt: number
}

/**
 * The npm pin fixes the library, NOT the WhatsApp protocol version. Passing the
 * live version is what keeps a pinned Baileys talking to a moving server; skip
 * it and the socket starts failing handshakes weeks later for no visible reason.
 */
async function resolveVersion(logger: Logger): Promise<[number, number, number] | undefined> {
  const cached = await tryRedis<string | null>((r) => r.get(BAILEYS_VERSION_KEY), null)
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as CachedVersion
      if (Date.now() - parsed.fetchedAt < VERSION_CACHE_MS && Array.isArray(parsed.version)) {
        return parsed.version
      }
    } catch {
      // fall through to a fresh fetch
    }
  }

  try {
    const { version } = await fetchLatestBaileysVersion()
    await tryRedis(
      (r) =>
        r.set(
          BAILEYS_VERSION_KEY,
          JSON.stringify({ version, fetchedAt: Date.now() } satisfies CachedVersion),
          "PX",
          VERSION_CACHE_MS
        ),
      null
    )
    return version as [number, number, number]
  } catch (err) {
    // Fall back to the version bundled with the pinned library.
    logger.warn({ err: (err as Error).message }, "could not fetch latest WhatsApp version")
    return undefined
  }
}

export interface BaileysTransportDeps {
  channelAccountId: number
  authState: AuthenticationState
  onCredsUpdate: () => void
  logLevel: string
  browser: [string, string, string]
}

export function createBaileysTransport(deps: BaileysTransportDeps): WaTransport {
  const logger = pino({ level: deps.logLevel }) as unknown as Logger
  const handlers = new Map<string, Handler[]>()
  let sock: WASocket | null = null
  /** Retains recent outbound messages so Baileys can answer a retry receipt. */
  const resendCache = new Map<string, proto.IMessage>()

  const emit = (event: string, payload: unknown): void => {
    for (const handler of handlers.get(event) ?? []) {
      try {
        ;(handler as (p: unknown) => void)(payload)
      } catch (err) {
        logger.error({ err: (err as Error).message, event }, "transport handler threw")
      }
    }
  }

  function remember(id: string | null | undefined, message: proto.IMessage | null | undefined) {
    if (!id || !message) return
    resendCache.set(id, message)
    // Bounded: only recent messages can be asked for again.
    if (resendCache.size > 200) {
      const oldest = resendCache.keys().next().value
      if (oldest) resendCache.delete(oldest)
    }
  }

  return {
    async start() {
      const version = await resolveVersion(logger)

      sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: {
          creds: deps.authState.creds,
          // Fronts the Prisma key store with an LRU. Without it, the per-message
          // Signal lookups become per-message database round trips.
          keys: makeCacheableSignalKeyStore(deps.authState.keys, logger),
        },
        logger,
        browser: deps.browser,
        // We broadcast the QR ourselves over Pusher; printing it would also dump
        // a live credential into the process logs.
        printQRInTerminal: false,
        // History sync is a separate, opt-in feature: turning it on here floods
        // the inbound pipeline and can fire a year of automations.
        syncFullHistory: false,
        /**
         * CRITICAL: with `true`, the linked device claims presence and the
         * customer's phone stops showing notifications for incoming messages.
         * That is the single most common complaint about QR integrations.
         */
        markOnlineOnConnect: false,
        // Avoids pulling link-preview-js/jimp into the runtime path.
        generateHighQualityLinkPreview: false,
        emitOwnEvents: false,
        defaultQueryTimeoutMs: 60_000,
        keepAliveIntervalMs: 25_000,
        retryRequestDelayMs: 500,
        getMessage: async (key) => resendCache.get(key.id ?? "") ?? undefined,
      })

      sock.ev.on("creds.update", () => {
        deps.onCredsUpdate()
        emit("creds", undefined)
      })

      sock.ev.on("connection.update", (update) => {
        if (update.qr) emit("qr", update.qr)

        if (update.connection === "open") {
          const user = sock?.user
          const payload: TransportOpenPayload = {
            jid: jidNormalizedUser(user?.id ?? ""),
            lid: user?.lid ? jidNormalizedUser(user.lid) : null,
            pushName: user?.name ?? null,
            platform: (user as { platform?: string } | undefined)?.platform ?? null,
          }
          emit("open", payload)
        }

        if (update.connection === "close") {
          const error = update.lastDisconnect?.error
          const statusCode =
            error instanceof Boom
              ? (error.output?.statusCode ?? null)
              : ((error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode ??
                null)
          const payload: TransportClosePayload = {
            statusCode: statusCode ?? null,
            message: error?.message ?? null,
          }
          emit("close", payload)
        }
      })

      sock.ev.on("messages.upsert", ({ messages, type }) => {
        // "append" is history sync backfill, not live traffic.
        if (type !== "notify") return

        const mapped: TransportMessage[] = []
        for (const msg of messages) {
          const id = msg.key?.id
          const remoteJid = normalizeJid(msg.key?.remoteJid ?? "")
          if (!id || !remoteJid || !msg.message) continue

          remember(id, msg.message)

          const media = extractMediaDescriptor(msg.message)
          mapped.push({
            id,
            remoteJid,
            fromMe: !!msg.key?.fromMe,
            pushName: msg.pushName ?? null,
            timestamp: toNumber(msg.messageTimestamp) ?? Math.floor(Date.now() / 1000),
            type: mapBaileysType(msg.message),
            text: extractBaileysBody(msg.message),
            payload: buildNormalizedPayload({
              message: msg.message,
              key: {
                id,
                remoteJid,
                fromMe: !!msg.key?.fromMe,
                participant: msg.key?.participant ?? null,
              },
              pushName: msg.pushName ?? null,
            }),
            media: media
              ? { mimetype: media.mimetype, filename: media.filename, ref: msg }
              : null,
          })
        }
        if (mapped.length) emit("messages", mapped)
      })

      const emitReceipts = (updates: { key: proto.IMessageKey; status?: number | null; error?: unknown }[]) => {
        const receipts: TransportReceipt[] = []
        for (const update of updates) {
          const id = update.key?.id
          if (!id) continue
          receipts.push({
            id,
            remoteJid: normalizeJid(update.key?.remoteJid ?? ""),
            status: update.status ?? null,
            error: update.error ? String((update.error as Error).message ?? update.error) : null,
          })
        }
        if (receipts.length) emit("receipts", receipts)
      }

      sock.ev.on("messages.update", (updates) => {
        emitReceipts(
          updates.map((u) => ({
            key: u.key,
            status: (u.update as { status?: number | null } | undefined)?.status ?? null,
          }))
        )
      })

      sock.ev.on("message-receipt.update", (updates) => {
        emitReceipts(
          updates.map((u) => ({
            key: u.key,
            status: (u.receipt as { receiptTimestamp?: unknown; readTimestamp?: unknown } | undefined)
              ?.readTimestamp
              ? 4 // READ
              : 3, // DELIVERY_ACK
          }))
        )
      })
    },

    async end() {
      // `end()`, never `logout()` — logout unlinks the device from the user's
      // phone permanently, which a restart must obviously not do.
      try {
        sock?.end(undefined)
      } finally {
        sock = null
      }
    },

    async logout() {
      try {
        await sock?.logout()
      } finally {
        sock = null
      }
    },

    async requestPairingCode(phoneDigits: string) {
      if (!sock) throw new Error("Socket is not started.")
      return sock.requestPairingCode(phoneDigits)
    },

    async sendMessage(jid: string, content: unknown): Promise<TransportSendResult> {
      if (!sock) throw new Error("Socket is not started.")
      const sent = await sock.sendMessage(jid, content as Parameters<WASocket["sendMessage"]>[1])
      const id = sent?.key?.id
      if (!id) throw new Error("WhatsApp accepted the message but returned no id.")
      remember(id, sent?.message ?? null)
      return { id }
    },

    async sendPresence(jid: string, kind: "composing" | "paused") {
      if (!sock) return
      try {
        await sock.sendPresenceUpdate(kind, jid)
      } catch {
        // Presence is cosmetic; never fail a send because typing failed.
      }
    },

    async readMessages(jid: string, ids: string[]) {
      if (!sock || ids.length === 0) return
      try {
        await sock.readMessages(ids.map((id) => ({ id, remoteJid: jid, fromMe: false })))
      } catch {
        // Read receipts are best-effort.
      }
    },

    async onWhatsApp(jids: string[]) {
      if (!sock) throw new Error("Socket is not started.")
      const results = (await sock.onWhatsApp(...jids)) ?? []
      return results.map((r) => ({
        jid: normalizeJid(r.jid),
        exists: !!r.exists,
        isBusiness: (r as { isBusiness?: boolean }).isBusiness,
      }))
    },

    async downloadMedia(ref: unknown): Promise<TransportMediaResult | null> {
      if (!sock) throw new Error("Socket is not started.")
      const msg = ref as proto.IWebMessageInfo
      const descriptor = extractMediaDescriptor(msg?.message)
      if (!descriptor) return null

      // Refuse oversized media before downloading rather than after.
      if (descriptor.fileLength != null && descriptor.fileLength > MEDIA_MAX_BYTES) return null

      const buffer = (await downloadMediaMessage(
        msg,
        "buffer",
        {},
        { reuploadRequest: sock.updateMediaMessage, logger }
      )) as Buffer

      if (!buffer || buffer.length === 0) return null
      if (buffer.length > MEDIA_MAX_BYTES) return null

      return {
        buffer,
        mimetype: descriptor.mimetype || "application/octet-stream",
        filename: descriptor.filename || "file",
      }
    },

    on(event: string, cb: Handler) {
      const list = handlers.get(event) ?? []
      list.push(cb)
      handlers.set(event, list)
    },
  } as WaTransport
}

/** Re-exported so the session manager can log a human-readable reason. */
export { DisconnectReason }
