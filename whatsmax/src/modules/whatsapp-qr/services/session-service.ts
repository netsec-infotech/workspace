/**
 * WhatsappQrSession CRUD and status transitions.
 *
 * Shared by the web process (create / consent / read state) and the gateway
 * (connection lifecycle writes). Deliberately free of `baileys` imports.
 */

import { randomUUID } from "crypto"
import type { Prisma, WhatsappQrSession } from "@prisma/client"
import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { whereWorkspace } from "@/lib/tenancy"
import {
  OWNER_STALE_MS,
  WHATSAPP_QR_CHANNEL,
  WHATSAPP_QR_PROVIDER,
  type QrSessionStatus,
} from "../constants"
import { resolvePacing, type PacingPolicy } from "./pacing"

export interface QrAccountView {
  id: number
  display_name: string
  status: string
  session: {
    status: QrSessionStatus
    phone_e164: string | null
    push_name: string | null
    platform: string | null
    wa_jid: string | null
    connected_at: Date | null
    last_seen_at: Date | null
    disconnect_reason: string | null
    last_error: string | null
    consented_at: Date | null
    qr_expires_at: Date | null
    qr_attempts: number
    /** False when no gateway has heartbeated recently — the number is not necessarily down. */
    gateway_alive: boolean
  } | null
}

/** Is the gateway that owns this session still alive? */
export function gatewayAlive(
  session: Pick<WhatsappQrSession, "owner_seen_at"> | null | undefined,
  now: Date = new Date()
): boolean {
  if (!session?.owner_seen_at) return false
  return now.getTime() - session.owner_seen_at.getTime() < OWNER_STALE_MS
}

/** Every QR account in a workspace, with its session state. */
export async function listQrAccounts(workspaceId: number): Promise<QrAccountView[]> {
  const accounts = await prisma.channelAccount.findMany({
    where: whereWorkspace(workspaceId, { channel: WHATSAPP_QR_CHANNEL }),
    orderBy: [{ id: "asc" }],
    select: { id: true, display_name: true, status: true },
  })
  if (accounts.length === 0) return []

  const sessions = await prisma.whatsappQrSession.findMany({
    where: { channel_account_id: { in: accounts.map((a) => a.id) } },
  })
  const byAccount = new Map(sessions.map((s) => [s.channel_account_id, s]))
  const now = new Date()

  return accounts.map((account) => {
    const session = byAccount.get(account.id)
    return {
      ...account,
      session: session
        ? {
            status: session.status as QrSessionStatus,
            phone_e164: session.phone_e164,
            push_name: session.push_name,
            platform: session.platform,
            wa_jid: session.wa_jid,
            connected_at: session.connected_at,
            last_seen_at: session.last_seen_at,
            disconnect_reason: session.disconnect_reason,
            last_error: session.last_error,
            consented_at: session.consented_at,
            qr_expires_at: session.qr_expires_at,
            qr_attempts: session.qr_attempts,
            gateway_alive: gatewayAlive(session, now),
          }
        : null,
    }
  })
}

/**
 * Fetch a QR account scoped to the workspace. Throws 404 rather than 403 for a
 * foreign account so the endpoint does not confirm that the id exists.
 */
export async function getQrAccount(workspaceId: number, accountId: number) {
  const account = await prisma.channelAccount.findFirst({
    where: whereWorkspace(workspaceId, { id: accountId, channel: WHATSAPP_QR_CHANNEL }),
  })
  if (!account) throw new HttpError(404, "WhatsApp QR account not found.")

  const session = await prisma.whatsappQrSession.findUnique({
    where: { channel_account_id: account.id },
  })
  return { account, session }
}

/**
 * Create a QR account plus its session row. The risk acknowledgement is
 * recorded here, at creation, and `connect` refuses to run without it.
 */
export async function createQrAccount(
  workspaceId: number,
  userId: number,
  input: { displayName: string; consented: boolean }
): Promise<{ accountId: number }> {
  if (!input.consented) {
    throw new HttpError(422, "You must acknowledge the risks before linking a WhatsApp number.")
  }

  const account = await prisma.channelAccount.create({
    data: {
      workspace_id: workspaceId,
      channel: WHATSAPP_QR_CHANNEL,
      provider: WHATSAPP_QR_PROVIDER,
      display_name: input.displayName.trim().slice(0, 128),
      // Inactive until the socket actually opens — an account that has never
      // linked must not appear in account pickers as if it could send.
      status: "inactive",
    },
  })

  await prisma.whatsappQrSession.create({
    data: {
      workspace_id: workspaceId,
      channel_account_id: account.id,
      status: "closed",
      consented_at: new Date(),
      consented_by: userId,
    },
  })

  return { accountId: account.id }
}

/** Patch session fields. Used by the gateway on every lifecycle event. */
export async function updateSession(
  channelAccountId: number,
  data: Prisma.WhatsappQrSessionUpdateInput
): Promise<void> {
  await prisma.whatsappQrSession.update({
    where: { channel_account_id: channelAccountId },
    data,
  })
}

/**
 * Move a session to a status and mirror the consequence onto the ChannelAccount,
 * which is what the rest of the app (account pickers, campaign "send from",
 * inbox banners) actually reads.
 */
export async function setSessionStatus(
  channelAccountId: number,
  status: QrSessionStatus,
  extra: Prisma.WhatsappQrSessionUpdateInput = {}
): Promise<void> {
  await prisma.$transaction([
    prisma.whatsappQrSession.update({
      where: { channel_account_id: channelAccountId },
      data: { status, ...extra },
    }),
    prisma.channelAccount.update({
      where: { id: channelAccountId },
      data: { status: channelAccountStatusFor(status) },
    }),
  ])
}

/** Only an open socket makes an account usable. */
export function channelAccountStatusFor(status: QrSessionStatus): "active" | "inactive" | "error" {
  switch (status) {
    case "open":
      return "active"
    case "logged_out":
    case "banned":
    case "error":
      return "error"
    default:
      return "inactive"
  }
}

/** Pacing policy for an account, with warmup anchored to the first connect. */
export async function pacingFor(channelAccountId: number): Promise<PacingPolicy> {
  const session = await prisma.whatsappQrSession.findUnique({
    where: { channel_account_id: channelAccountId },
    select: { pacing_json: true, connected_at: true },
  })
  return resolvePacing(session?.pacing_json, session?.connected_at ?? null)
}

/**
 * Guard for anything that needs a live socket (campaign launch, bulk verify).
 * Each failure names what the operator has to do about it.
 */
export async function assertQrSessionReady(
  workspaceId: number,
  accountId: number
): Promise<void> {
  const { account, session } = await getQrAccount(workspaceId, accountId)

  if (!session) throw new HttpError(422, "This WhatsApp number has never been linked.")
  if (!session.consented_at) {
    throw new HttpError(422, "The risk acknowledgement for this number is missing.")
  }
  if (session.status === "banned") {
    throw new HttpError(422, "This WhatsApp number has been blocked by WhatsApp.")
  }
  if (session.status === "logged_out") {
    throw new HttpError(422, "This WhatsApp number was unlinked. Scan the QR again to reconnect.")
  }
  if (session.status !== "open" || account.status !== "active") {
    throw new HttpError(422, "This WhatsApp number is not connected.")
  }
  if (!gatewayAlive(session)) {
    throw new HttpError(
      422,
      "The WhatsApp gateway process is not running, so this number cannot send right now."
    )
  }
}

/** A fresh uuid for verification batches (mirrors the app's other uuid columns). */
export function newUuid(): string {
  return randomUUID()
}
