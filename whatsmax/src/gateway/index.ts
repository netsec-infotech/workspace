/**
 * WhatsApp QR gateway entrypoint (`npm run gateway`).
 *
 * The fourth long-lived process, alongside `web`, `worker` and `scheduler`.
 * It is the only one that imports `baileys` or holds a socket; everything else
 * reaches it through Redis.
 *
 * Deployment rule, in bold in the docs: run EXACTLY ONE of these. The ownership
 * lock is a safety net for deploy overlap, not a scale-out story — two gateways
 * racing for a session kick each other off forever.
 */

import "@/lib/load-env"

import type { Worker } from "bullmq"
import { prisma } from "@/lib/db"
import { getRedis, closeBlockingRedis } from "@/lib/redis"
import { registerLocalGateway, clearLocalGateway } from "@/modules/whatsapp-qr/services/bridge"
import { RESTARTABLE_STATUSES } from "@/modules/whatsapp-qr/constants"
import { gatewayConfig } from "./config"
import { createGatewayWorker, localHandlerFor } from "./queue-consumer"
import { SessionManager } from "./session-manager"

const log = (message: string, meta?: Record<string, unknown>) =>
  console.log(`[gateway] ${message}`, meta ?? "")

async function assertRedis(): Promise<void> {
  const redis = getRedis()
  // Unlike the rest of the app, the gateway cannot degrade without Redis: the
  // ownership lock fails closed, so no Redis means no sessions at all. Better
  // to exit and let the supervisor restart than to sit up doing nothing.
  await Promise.race([
    redis.ping(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Redis did not respond within 5s")), 5000)
    ),
  ])
}

async function rehydrate(sessions: SessionManager): Promise<void> {
  const rows = await prisma.whatsappQrSession.findMany({
    // No channel filter needed: a WhatsappQrSession only ever exists for a
    // whatsapp_qr ChannelAccount (createQrAccount is the sole writer).
    where: {
      status: { in: RESTARTABLE_STATUSES },
      creds_enc: { not: null },
      consented_at: { not: null },
    },
    select: {
      id: true,
      workspace_id: true,
      channel_account_id: true,
      status: true,
      pairing_phone: true,
    },
    orderBy: { id: "asc" },
  })

  if (rows.length === 0) {
    log("no sessions to restore")
    return
  }

  log(`restoring ${rows.length} session(s)`)
  for (const [index, row] of rows.entries()) {
    // Staggered: fifty numbers reconnecting in the same second is precisely the
    // traffic shape that gets an IP flagged.
    if (index > 0) await sleep(gatewayConfig.bootStaggerMs)
    const outcome = await sessions.start(row)
    if (outcome.status !== "started") {
      log("session not started", { channelAccountId: row.channel_account_id, ...outcome })
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function main(): Promise<void> {
  if (!gatewayConfig.enabled) {
    log("WHATSAPP_QR_ENABLED is not set — exiting without starting any session")
    process.exit(0)
  }

  log("starting", {
    gatewayId: gatewayConfig.gatewayId,
    transport: gatewayConfig.transport,
    maxSessions: gatewayConfig.maxSessions,
  })

  try {
    await assertRedis()
  } catch (err) {
    console.error("[gateway] Redis is unreachable — refusing to start.", (err as Error).message)
    process.exit(1)
  }

  const redis = getRedis()
  const sessions = new SessionManager(redis)

  // Lets campaign sends and verification chunks that the gateway runs for
  // itself skip the Redis round trip while using the same code path.
  registerLocalGateway(localHandlerFor(sessions))

  await rehydrate(sessions)

  const worker: Worker = createGatewayWorker(redis, sessions)
  log("consuming jobs", { queue: "whatsapp-qr", concurrency: gatewayConfig.concurrency })

  const heartbeat = setInterval(() => {
    void sessions.heartbeat().catch((err) => {
      console.error("[gateway] heartbeat failed:", (err as Error).message)
    })
  }, gatewayConfig.heartbeatMs)

  let shuttingDown = false
  const shutdown = async (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    log(`${signal} received — shutting down`)

    clearInterval(heartbeat)
    clearLocalGateway()

    const deadline = setTimeout(() => {
      console.error("[gateway] graceful shutdown timed out — exiting")
      process.exit(1)
    }, gatewayConfig.shutdownTimeoutMs)

    try {
      await worker.close()
      // stop(), never logout(): unlinking the device on every deploy would make
      // the customer re-scan a QR after each release.
      await sessions.shutdown()
      await closeBlockingRedis()
      await prisma.$disconnect()
    } catch (err) {
      console.error("[gateway] shutdown error:", (err as Error).message)
    } finally {
      clearTimeout(deadline)
    }

    log("stopped")
    process.exit(0)
  }

  process.on("SIGINT", () => void shutdown("SIGINT"))
  process.on("SIGTERM", () => void shutdown("SIGTERM"))
}

main().catch((err) => {
  console.error("[gateway] fatal:", err)
  process.exit(1)
})
