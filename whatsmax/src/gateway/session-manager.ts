/**
 * Owns the live WhatsApp sockets: one `Session` per whatsapp_qr ChannelAccount.
 *
 * Responsibilities, in order of importance:
 *  1. Never let two processes hold the same session (see lock.ts — fails closed).
 *  2. Turn transport lifecycle events into durable state the web process reads.
 *  3. Decide reconnect vs relink vs stop, via the pure table in disconnect.ts.
 */

import type { Redis } from "ioredis"
import { prisma } from "@/lib/db"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { notifyUsers } from "@/lib/notifications"
import {
  QR_MAX_ATTEMPTS,
  QR_TTL_MS,
  type QrSessionStatus,
} from "@/modules/whatsapp-qr/constants"
import { decideOnClose, disconnectMessage } from "@/modules/whatsapp-qr/services/disconnect"
import { jidToPhone } from "@/modules/whatsapp-qr/services/jid"
import {
  channelAccountStatusFor,
  setSessionStatus,
  updateSession,
} from "@/modules/whatsapp-qr/services/session-service"
import { createPrismaAuthState, type PrismaAuthState } from "./auth-store"
import { gatewayConfig } from "./config"
import { acquireOwnerLock, type OwnerLock } from "./lock"
import type { WaTransport } from "./transport"
import { createBaileysTransport } from "./transport-baileys"
import { createScriptedTransport } from "./transport-scripted"

export interface SessionRow {
  id: number
  workspace_id: number
  channel_account_id: number
  status: string
  pairing_phone: string | null
}

interface Session {
  row: SessionRow
  transport: WaTransport
  auth: PrismaAuthState
  lock: OwnerLock
  consecutiveFailures: number
  qrAttempts: number
  stopping: boolean
  renewTimer: ReturnType<typeof setInterval> | null
  reconnectTimer: ReturnType<typeof setTimeout> | null
  /** Set when a pairing code was requested so `open` can clear it. */
  pairingRequested: boolean
}

export type StartOutcome =
  | { status: "started" }
  | { status: "already-running" }
  | { status: "held" }
  | { status: "unavailable"; error: string }
  | { status: "capacity" }

export class SessionManager {
  private readonly sessions = new Map<number, Session>()

  constructor(private readonly redis: Redis) {}

  has(channelAccountId: number): boolean {
    return this.sessions.has(channelAccountId)
  }

  transportFor(channelAccountId: number): WaTransport | undefined {
    return this.sessions.get(channelAccountId)?.transport
  }

  ownedIds(): number[] {
    return [...this.sessions.keys()]
  }

  /** Start (or adopt) a session. Idempotent. */
  async start(row: SessionRow): Promise<StartOutcome> {
    if (this.sessions.has(row.channel_account_id)) return { status: "already-running" }
    if (this.sessions.size >= gatewayConfig.maxSessions) {
      console.warn("[waqr] refusing to start session — at capacity", {
        channelAccountId: row.channel_account_id,
        max: gatewayConfig.maxSessions,
      })
      return { status: "capacity" }
    }

    const outcome = await acquireOwnerLock(
      this.redis,
      row.channel_account_id,
      gatewayConfig.gatewayId
    )
    if (outcome.status === "held") return { status: "held" }
    if (outcome.status === "unavailable") {
      // Fail closed: no lock, no socket. Two gateways on one session kick each
      // other off forever, which is both broken and a ban signal.
      console.error("[waqr] cannot verify session ownership — refusing to start", {
        channelAccountId: row.channel_account_id,
        error: outcome.error,
      })
      return { status: "unavailable", error: outcome.error }
    }

    const auth = await createPrismaAuthState(row.id)
    const transport =
      gatewayConfig.transport === "scripted"
        ? createScriptedTransport(row.channel_account_id)
        : createBaileysTransport({
            channelAccountId: row.channel_account_id,
            authState: auth.state,
            onCredsUpdate: () => void auth.saveCreds().catch(() => {}),
            logLevel: gatewayConfig.logLevel,
            browser: [...gatewayConfig.browser] as [string, string, string],
          })

    const session: Session = {
      row,
      transport,
      auth,
      lock: outcome.lock,
      consecutiveFailures: 0,
      qrAttempts: 0,
      stopping: false,
      renewTimer: null,
      reconnectTimer: null,
      pairingRequested: false,
    }
    this.sessions.set(row.channel_account_id, session)
    this.wire(session)

    // Renew the lease well inside its TTL; losing it means another gateway has
    // taken over and this one must let go rather than fight.
    session.renewTimer = setInterval(() => {
      void session.lock.renew().then((held) => {
        if (!held && !session.stopping) {
          console.warn("[waqr] lost session ownership — stopping", {
            channelAccountId: row.channel_account_id,
          })
          void this.stop(row.channel_account_id, { reason: "ownership_lost" })
        }
      })
    }, 30_000)

    await this.persistStatus(session, "connecting", { last_error: null, disconnect_reason: null })
    await this.markOwner(session)

    try {
      await transport.start()
    } catch (err) {
      await this.persistStatus(session, "error", { last_error: (err as Error).message })
      await this.stop(row.channel_account_id, { reason: "start_failed" })
      return { status: "unavailable", error: (err as Error).message }
    }

    return { status: "started" }
  }

  /** Stop a session without unlinking the device. */
  async stop(
    channelAccountId: number,
    opts: { reason?: string; status?: QrSessionStatus } = {}
  ): Promise<void> {
    const session = this.sessions.get(channelAccountId)
    if (!session) return

    session.stopping = true
    this.sessions.delete(channelAccountId)

    if (session.renewTimer) clearInterval(session.renewTimer)
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer)

    try {
      await session.transport.end()
    } catch {
      /* the socket is going away regardless */
    }
    try {
      await session.auth.flush()
    } catch {
      /* best effort */
    }

    if (opts.status) {
      await this.persistStatus(session, opts.status, {
        disconnect_reason: opts.reason ?? null,
      })
    }
    await session.lock.release()
  }

  /** Unlink the device from the user's phone, then wipe the credentials. */
  async logout(channelAccountId: number): Promise<void> {
    const session = this.sessions.get(channelAccountId)
    if (session) {
      try {
        await session.transport.logout()
      } catch {
        /* proceed to clear local state regardless */
      }
      await session.auth.clear()
      await this.stop(channelAccountId, { reason: "manual_logout", status: "logged_out" })
      return
    }

    // Not running here — clear stored credentials so a relink starts clean.
    const row = await prisma.whatsappQrSession.findUnique({
      where: { channel_account_id: channelAccountId },
      select: { id: true },
    })
    if (!row) return
    const auth = await createPrismaAuthState(row.id)
    await auth.clear()
    await setSessionStatus(channelAccountId, "logged_out", { disconnect_reason: "manual_logout" })
  }

  async requestPairingCode(channelAccountId: number, phoneDigits: string): Promise<string> {
    const session = this.sessions.get(channelAccountId)
    if (!session) throw new Error("This WhatsApp session is not running.")
    session.pairingRequested = true
    const code = await session.transport.requestPairingCode(phoneDigits)
    await updateSession(channelAccountId, {
      status: "pairing_pending",
      pairing_phone: phoneDigits,
      pairing_code: code,
      qr: null,
    })
    await this.broadcastStatus(session, "pairing_pending", { pairing_code: code })
    return code
  }

  /** Heartbeat so the UI can tell "gateway down" from "number offline". */
  async heartbeat(): Promise<void> {
    const ids = this.ownedIds()
    if (ids.length === 0) return
    await prisma.whatsappQrSession.updateMany({
      where: { channel_account_id: { in: ids } },
      data: { owner_id: gatewayConfig.gatewayId, owner_seen_at: new Date() },
    })
  }

  async shutdown(): Promise<void> {
    await Promise.allSettled(this.ownedIds().map((id) => this.stop(id, { reason: "shutdown" })))
  }

  // ── internals ─────────────────────────────────────────────────────────────

  private wire(session: Session): void {
    const accountId = session.row.channel_account_id

    session.transport.on("qr", (qr: string) => {
      void this.onQr(session, qr)
    })

    session.transport.on("open", (payload) => {
      void this.onOpen(session, payload)
    })

    session.transport.on("close", (payload) => {
      void this.onClose(session, payload.statusCode, payload.message ?? null)
    })

    session.transport.on("creds", () => {
      void session.auth.saveCreds().catch((err) => {
        console.error("[waqr] saving credentials failed", {
          channelAccountId: accountId,
          error: (err as Error).message,
        })
      })
    })
  }

  private async onQr(session: Session, qr: string): Promise<void> {
    session.qrAttempts += 1

    // Baileys regenerates a QR forever. Stop after a few rotations rather than
    // holding a socket open for someone who walked away.
    if (session.qrAttempts > QR_MAX_ATTEMPTS) {
      await this.stop(session.row.channel_account_id, {
        reason: "qr_timeout",
        status: "closed",
      })
      await this.broadcastStatus(session, "closed", { reason: "qr_timeout" })
      return
    }

    const expiresAt = new Date(Date.now() + QR_TTL_MS)
    await updateSession(session.row.channel_account_id, {
      status: "qr_pending",
      qr,
      qr_expires_at: expiresAt,
      qr_attempts: session.qrAttempts,
    })

    // Raw string, not a rendered PNG: a data URL is 1.5-3KB of base64 against
    // Pusher's 10KB message ceiling, and the client can render it far better.
    await broadcast(CHANNELS.workspace(session.row.workspace_id), EVENTS.whatsappQrQr, {
      channel_account_id: session.row.channel_account_id,
      qr,
      expires_at: expiresAt.toISOString(),
      attempt: session.qrAttempts,
      max_attempts: QR_MAX_ATTEMPTS,
    })
  }

  private async onOpen(
    session: Session,
    payload: { jid: string; lid?: string | null; pushName?: string | null; platform?: string | null }
  ): Promise<void> {
    session.consecutiveFailures = 0
    session.qrAttempts = 0

    const phone = jidToPhone(payload.jid)
    const existing = await prisma.whatsappQrSession.findUnique({
      where: { channel_account_id: session.row.channel_account_id },
      select: { connected_at: true },
    })

    await prisma.$transaction([
      prisma.whatsappQrSession.update({
        where: { channel_account_id: session.row.channel_account_id },
        data: {
          status: "open",
          qr: null,
          qr_expires_at: null,
          qr_attempts: 0,
          pairing_code: null,
          wa_jid: payload.jid,
          wa_lid: payload.lid ?? null,
          phone_e164: phone,
          push_name: payload.pushName ?? null,
          platform: payload.platform ?? null,
          // Anchors the warmup ramp: only set on the FIRST successful link, so
          // a reconnect does not restart the account back at 30 messages a day.
          connected_at: existing?.connected_at ?? new Date(),
          last_seen_at: new Date(),
          disconnect_reason: null,
          last_error: null,
          owner_id: gatewayConfig.gatewayId,
          owner_seen_at: new Date(),
        },
      }),
      prisma.channelAccount.update({
        where: { id: session.row.channel_account_id },
        data: { status: "active", phone_number_id: phone },
      }),
    ])

    await this.broadcastStatus(session, "open", { phone_e164: phone })
  }

  private async onClose(
    session: Session,
    statusCode: number | null,
    message: string | null
  ): Promise<void> {
    if (session.stopping) return

    const decision = decideOnClose(statusCode, session.consecutiveFailures)

    switch (decision.action) {
      case "restart":
        // Fires on every first link. Reconnect immediately with the same creds.
        await this.reconnect(session, 0, decision.reason)
        return

      case "reconnect":
        session.consecutiveFailures += 1
        await updateSession(session.row.channel_account_id, {
          status: "connecting",
          disconnect_reason: decision.reason,
          last_error: message,
        })
        await this.reconnect(session, decision.delayMs, decision.reason)
        return

      case "relink": {
        if (decision.clearAuth) await session.auth.clear()
        await this.stop(session.row.channel_account_id, {
          reason: decision.reason,
          status: decision.status,
        })
        await this.broadcastStatus(session, decision.status, { reason: decision.reason })
        await this.notifyDisconnected(session, decision.reason)
        return
      }

      case "stop":
        await this.stop(session.row.channel_account_id, {
          reason: decision.reason,
          status: decision.status,
        })
        await this.broadcastStatus(session, decision.status, { reason: decision.reason })
        await this.notifyDisconnected(session, decision.reason)
        return
    }
  }

  /** Rebuild the socket in place, keeping the lock we already hold. */
  private async reconnect(session: Session, delayMs: number, reason: string): Promise<void> {
    if (session.stopping) return
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer)

    session.reconnectTimer = setTimeout(() => {
      void (async () => {
        if (session.stopping) return
        try {
          await session.transport.end()
        } catch {
          /* replacing it anyway */
        }

        const rebuilt =
          gatewayConfig.transport === "scripted"
            ? createScriptedTransport(session.row.channel_account_id)
            : createBaileysTransport({
                channelAccountId: session.row.channel_account_id,
                authState: session.auth.state,
                onCredsUpdate: () => void session.auth.saveCreds().catch(() => {}),
                logLevel: gatewayConfig.logLevel,
                browser: [...gatewayConfig.browser] as [string, string, string],
              })

        session.transport = rebuilt
        this.wire(session)

        try {
          await rebuilt.start()
        } catch (err) {
          console.error("[waqr] reconnect failed", {
            channelAccountId: session.row.channel_account_id,
            reason,
            error: (err as Error).message,
          })
          await this.onClose(session, null, (err as Error).message)
        }
      })()
    }, delayMs)
  }

  private async persistStatus(
    session: Session,
    status: QrSessionStatus,
    extra: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      await prisma.$transaction([
        prisma.whatsappQrSession.update({
          where: { channel_account_id: session.row.channel_account_id },
          data: { status, ...extra },
        }),
        prisma.channelAccount.update({
          where: { id: session.row.channel_account_id },
          data: { status: channelAccountStatusFor(status) },
        }),
      ])
    } catch (err) {
      console.error("[waqr] persisting session status failed", {
        channelAccountId: session.row.channel_account_id,
        status,
        error: (err as Error).message,
      })
    }
  }

  private async markOwner(session: Session): Promise<void> {
    await updateSession(session.row.channel_account_id, {
      owner_id: gatewayConfig.gatewayId,
      owner_seen_at: new Date(),
    })
  }

  private async broadcastStatus(
    session: Session,
    status: QrSessionStatus,
    extra: Record<string, unknown> = {}
  ): Promise<void> {
    await broadcast(CHANNELS.workspace(session.row.workspace_id), EVENTS.whatsappQrStatus, {
      channel_account_id: session.row.channel_account_id,
      status,
      ...extra,
    })
  }

  /** Tell the workspace their number went down, and what to do about it. */
  private async notifyDisconnected(session: Session, reason: string): Promise<void> {
    try {
      const members = await prisma.user.findMany({
        where: { workspace_id: session.row.workspace_id },
        select: { id: true },
      })
      if (members.length === 0) return

      await notifyUsers(
        members.map((m) => m.id),
        "whatsapp_qr_disconnected",
        {
          title: "WhatsApp number disconnected",
          message: disconnectMessage(reason),
          channel_account_id: session.row.channel_account_id,
          url: "/app/inbox/setup",
        },
        { push: true }
      )
    } catch (err) {
      console.error("[waqr] disconnect notification failed", {
        channelAccountId: session.row.channel_account_id,
        error: (err as Error).message,
      })
    }
  }
}
