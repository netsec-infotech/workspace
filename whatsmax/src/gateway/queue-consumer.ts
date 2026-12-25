/**
 * The gateway's BullMQ consumer.
 *
 * Only this process consumes `QUEUES.whatsappQr` — the normal worker skips it
 * via WORKER_QUEUES, because these jobs need a live socket that only the
 * gateway holds.
 *
 * Every job answers its caller through the reply key, always, including on
 * failure. A caller that gets no reply treats the outcome as UNKNOWN rather
 * than failed, so a silent drop here would leave a message stuck at "queued".
 */

import { Worker, type ConnectionOptions, type Job } from "bullmq"
import type { Redis } from "ioredis"
import { prisma } from "@/lib/db"
import { QUEUES } from "@/lib/queue"
import { replyToCaller, type GatewayJob } from "@/modules/whatsapp-qr/services/bridge"
import { pairingDigits } from "@/modules/whatsapp-qr/services/jid"
import { gatewayConfig } from "./config"
import type { SessionManager } from "./session-manager"

/** Re-dispatch budget when a job lands on a gateway that does not own the account. */
const MAX_HOPS = 5
const HOP_DELAY_MS = 2000

interface JobData extends Record<string, unknown> {
  replyId?: string
  deadlineAt?: number
  hops?: number
  channelAccountId?: number
}

export function createGatewayWorker(redis: Redis, sessions: SessionManager): Worker {
  const worker = new Worker(
    QUEUES.whatsappQr,
    async (job: Job<JobData>) => {
      const data = job.data ?? {}
      try {
        const result = await runJob(job.name, data, sessions)
        await replyToCaller(redis, data.replyId, { ok: true, result })
        return result
      } catch (err) {
        const error = err as Error & { code?: string }
        await replyToCaller(redis, data.replyId, {
          ok: false,
          error: error.message,
          code: error.code,
        })
        // Rethrow so the job is recorded as failed for the admin queue view.
        throw err
      }
    },
    {
      connection: redis as unknown as ConnectionOptions,
      concurrency: gatewayConfig.concurrency,
    }
  )

  worker.on("failed", (job, err) => {
    console.error(`[waqr:worker] job "${job?.name}" failed:`, err?.message)
  })
  worker.on("error", (err) => {
    console.error("[waqr:worker] error:", err.message)
  })

  return worker
}

/**
 * Dispatch one job. Exported so the in-process short-circuit in bridge.ts can
 * route a local call through exactly the same code path as a queued one.
 */
export async function runJob(
  name: string,
  data: JobData,
  sessions: SessionManager
): Promise<unknown> {
  switch (name) {
    case "control":
      return handleControl(data, sessions)
    case "pairing-code":
      return handlePairingCode(data, sessions)
    default:
      throw new Error(`Unknown gateway job "${name}".`)
  }
}

/** Route a local GatewayJob (bridge short-circuit) through `runJob`. */
export function localHandlerFor(sessions: SessionManager) {
  return async <T>(job: GatewayJob): Promise<T> => {
    return (await runJob(job.name, job.data as JobData, sessions)) as T
  }
}

async function handleControl(data: JobData, sessions: SessionManager): Promise<unknown> {
  const channelAccountId = Number(data.channelAccountId)
  const action = String(data.action ?? "")
  if (!Number.isFinite(channelAccountId)) throw new Error("channelAccountId is required.")

  switch (action) {
    case "start": {
      const row = await loadSessionRow(channelAccountId)
      const outcome = await sessions.start(row)
      if (outcome.status === "unavailable") {
        throw new Error(`The WhatsApp gateway could not start this session: ${outcome.error}`)
      }
      if (outcome.status === "capacity") {
        throw new Error("The WhatsApp gateway is at capacity. Contact your administrator.")
      }
      return { status: outcome.status }
    }

    case "stop":
      await sessions.stop(channelAccountId, { reason: "manual_stop", status: "closed" })
      return { status: "stopped" }

    case "restart":
      await sessions.stop(channelAccountId, { reason: "manual_restart" })
      return { status: (await sessions.start(await loadSessionRow(channelAccountId))).status }

    case "logout":
      await sessions.logout(channelAccountId)
      return { status: "logged_out" }

    default:
      throw new Error(`Unknown control action "${action}".`)
  }
}

async function handlePairingCode(data: JobData, sessions: SessionManager): Promise<unknown> {
  const channelAccountId = Number(data.channelAccountId)
  const digits = pairingDigits(String(data.phone ?? ""))
  if (!Number.isFinite(channelAccountId)) throw new Error("channelAccountId is required.")
  if (digits.length < 7) throw new Error("Enter the full phone number, including the country code.")

  // The socket must already be starting — a pairing code is requested on a live
  // connection that has not yet been authenticated.
  if (!sessions.has(channelAccountId)) {
    await sessions.start(await loadSessionRow(channelAccountId))
    // Give the socket a moment to reach the point where it can issue a code.
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }

  const code = await sessions.requestPairingCode(channelAccountId, digits)
  return { code }
}

async function loadSessionRow(channelAccountId: number) {
  const row = await prisma.whatsappQrSession.findUnique({
    where: { channel_account_id: channelAccountId },
    select: {
      id: true,
      workspace_id: true,
      channel_account_id: true,
      status: true,
      pairing_phone: true,
      consented_at: true,
    },
  })
  if (!row) throw new Error("This WhatsApp account has no session record.")
  if (!row.consented_at) {
    throw new Error("The risk acknowledgement for this number is missing.")
  }
  return row
}

/** True when a job targets an account this gateway does not own. */
export function shouldHop(data: JobData, sessions: SessionManager): boolean {
  const id = Number(data.channelAccountId)
  if (!Number.isFinite(id)) return false
  return !sessions.has(id) && (Number(data.hops) || 0) < MAX_HOPS
}

export { MAX_HOPS, HOP_DELAY_MS }
