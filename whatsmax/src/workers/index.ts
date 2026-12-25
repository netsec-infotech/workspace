import "@/lib/load-env"

import { Worker, type ConnectionOptions } from "bullmq"
import { WORKER_QUEUES } from "@/lib/queue"
import { getRedis } from "@/lib/redis"
import { ECOM_BACKOFF_TYPE, ecommerceBackoffDelay } from "@/modules/ecommerce/services/jobs"
import { getFailedHandler, getHandlers } from "./registry"
import { register as registerCoreHandlers } from "./handlers/core"
import { register as registerAiHandlers } from "./handlers/ai"
import { register as registerAutomationHandlers } from "./handlers/automation"
import { register as registerBroadcastHandlers } from "./handlers/broadcast"
import { register as registerEcommerceHandlers } from "./handlers/ecommerce"
import { register as registerInboxInboundHandlers } from "./handlers/inbox-inbound"
import { register as registerLeadsHandlers } from "./handlers/leads"
import { register as registerSocialHandlers } from "./handlers/social"
import { register as registerWhatsappInboundHandlers } from "./handlers/whatsapp-inbound"
import { register as registerWhatsappTemplateHandlers } from "./handlers/whatsapp-templates"

/**
 * Queue worker entrypoint (`npm run worker`). Spawns one BullMQ Worker per queue
 * in QUEUES and dispatches jobs by name through the handler registry — the
 * Next.js equivalent of `php artisan queue:work`.
 */

registerCoreHandlers()
registerAiHandlers()
registerAutomationHandlers()
registerBroadcastHandlers()
registerEcommerceHandlers()
registerInboxInboundHandlers()
registerLeadsHandlers()
registerSocialHandlers()
registerWhatsappInboundHandlers()
registerWhatsappTemplateHandlers()

const connection = getRedis() as unknown as ConnectionOptions
// WORKER_QUEUES, not every queue: the `whatsapp-qr` queue belongs to the
// gateway process, which is the only one holding the sockets its jobs need.
const queueNames = WORKER_QUEUES

const workers = queueNames.map((queueName) => {
  const worker = new Worker(
    queueName,
    async (job) => {
      const handler = getHandlers().get(queueName)?.get(job.name)
      if (!handler) {
        console.warn(`[worker:${queueName}] no handler registered for job "${job.name}" — skipping`)
        return
      }
      await handler(job.data)
    },
    {
      connection,
      concurrency: 5,
      settings: {
        // Custom (non-builtin) backoff types. "ecommerce-ladder" = Laravel's
        // $backoff = [30, 120, 300]; anything unknown keeps the 5 s default.
        backoffStrategy: (attemptsMade, type) =>
          type === ECOM_BACKOFF_TYPE ? ecommerceBackoffDelay(attemptsMade) : 5000,
      },
    }
  )

  worker.on("failed", (job, err) => {
    console.error(
      `[worker:${queueName}] job "${job?.name ?? "unknown"}" #${job?.id ?? "?"} failed: ${err.message}`
    )
    // Laravel failed() parity: run the job's give-up hook once attempts are spent.
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      const onFailed = getFailedHandler(queueName, job.name)
      if (onFailed) void onFailed(job.data, err).catch(() => {})
    }
  })
  worker.on("error", (err) => {
    console.error(`[worker:${queueName}] worker error: ${err.message}`)
  })

  return worker
})

console.info(`[worker] listening on ${workers.length} queues: ${queueNames.join(", ")}`)

let shuttingDown = false
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return
  shuttingDown = true
  console.info(`[worker] ${signal} received — closing workers…`)
  await Promise.allSettled(workers.map((w) => w.close()))
  process.exit(0)
}

process.on("SIGINT", () => void shutdown("SIGINT"))
process.on("SIGTERM", () => void shutdown("SIGTERM"))
