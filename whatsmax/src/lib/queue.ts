import { Queue, type JobsOptions, type ConnectionOptions } from "bullmq"
import { getRedis } from "@/lib/redis"

/**
 * BullMQ queue registry — the Next.js equivalent of Laravel's queued Jobs.
 * Workers that consume these live in src/workers/*.
 */

export const QUEUES = {
  whatsapp: "whatsapp",
  inbound: "inbound",
  broadcast: "broadcast",
  campaign: "campaign",
  automation: "automation",
  ai: "ai",
  social: "social",
  ecommerce: "ecommerce",
  webhooks: "webhooks",
  leads: "leads",
  billing: "billing",
  mail: "mail",
  /**
   * Consumed by the `gateway` process (src/gateway), NOT by src/workers.
   * The jobs here need a live Baileys socket, which only the gateway holds.
   */
  whatsappQr: "whatsapp-qr",
} as const

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]

/**
 * Queues the normal BullMQ worker process consumes.
 *
 * Deliberately NOT `Object.values(QUEUES)`: src/workers/index.ts spins one
 * Worker per name, so including `whatsapp-qr` would make the worker steal jobs
 * meant for the gateway and drop them with "no handler registered".
 */
export const WORKER_QUEUES: QueueName[] = Object.values(QUEUES).filter(
  (name) => name !== QUEUES.whatsappQr
)

/** Queues the gateway process consumes. */
export const GATEWAY_QUEUES: QueueName[] = [QUEUES.whatsappQr]

const registry = new Map<string, Queue>()

export function getQueue(name: QueueName): Queue {
  let q = registry.get(name)
  if (!q) {
    q = new Queue(name, {
      connection: getRedis() as unknown as ConnectionOptions,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    })
    registry.set(name, q)
  }
  return q
}

/** Enqueue a job. Safe no-op semantics: throws only if Redis is truly required. */
export async function dispatch(
  queue: QueueName,
  jobName: string,
  data: Record<string, unknown>,
  opts?: JobsOptions
) {
  return getQueue(queue).add(jobName, data, opts)
}

// ── Failed-job administration ───────────────────────────────────────────────
// Port of Admin\QueueController, which reads Laravel's `failed_jobs` table and
// shells out to `queue:retry` / `queue:flush`. BullMQ keeps failed jobs in Redis
// instead, so the same operations go through the Queue API.

export interface FailedJobRow {
  /** Composite so the id is unique across queues, e.g. "campaign:1042". */
  id: string
  queue: string
  jobId: string
  name: string
  attempts: number
  failedReason: string
  failedAt: string | null
}

/** Parse the composite id back into its queue + BullMQ job id. */
export function parseFailedJobId(id: string): { queue: QueueName; jobId: string } | null {
  const sep = id.indexOf(":")
  if (sep <= 0) return null
  const queue = id.slice(0, sep)
  const jobId = id.slice(sep + 1)
  if (!jobId) return null
  if (!Object.hasOwn(QUEUES, queue)) return null
  return { queue: queue as QueueName, jobId }
}

/**
 * Failed jobs across every queue, newest first.
 *
 * A dead Redis must not take the admin page down with it — the caller sees an
 * empty list, the same way the Laravel controller swallows a missing
 * `failed_jobs` table.
 */
export async function listFailedJobs(limit = 100): Promise<FailedJobRow[]> {
  const rows: FailedJobRow[] = []

  for (const name of Object.values(QUEUES)) {
    try {
      const jobs = await getQueue(name).getFailed(0, limit - 1)
      for (const job of jobs) {
        rows.push({
          id: `${name}:${job.id}`,
          queue: name,
          jobId: String(job.id),
          name: job.name,
          attempts: job.attemptsMade,
          failedReason: (job.failedReason ?? "").slice(0, 300),
          failedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
        })
      }
    } catch {
      /* queue unreachable — skip it rather than failing the whole page */
    }
  }

  rows.sort((a, b) => (b.failedAt ?? "").localeCompare(a.failedAt ?? ""))
  return rows.slice(0, limit)
}

/** Re-queue one failed job. Returns false when it no longer exists. */
export async function retryFailedJob(id: string): Promise<boolean> {
  const parsed = parseFailedJobId(id)
  if (!parsed) return false
  const job = await getQueue(parsed.queue).getJob(parsed.jobId)
  if (!job) return false
  await job.retry("failed")
  return true
}

/** Delete one failed job. Returns false when it no longer exists. */
export async function removeFailedJob(id: string): Promise<boolean> {
  const parsed = parseFailedJobId(id)
  if (!parsed) return false
  const job = await getQueue(parsed.queue).getJob(parsed.jobId)
  if (!job) return false
  await job.remove()
  return true
}

/** Re-queue every failed job on every queue. @returns how many were retried. */
export async function retryAllFailedJobs(): Promise<number> {
  let count = 0
  for (const name of Object.values(QUEUES)) {
    try {
      const queue = getQueue(name)
      // getFailed() is paged; drain in batches so a large backlog is fully covered.
      for (;;) {
        const jobs = await queue.getFailed(0, 99)
        if (jobs.length === 0) break
        for (const job of jobs) {
          await job.retry("failed")
          count++
        }
      }
    } catch {
      /* queue unreachable — skip */
    }
  }
  return count
}

/** Delete every failed job on every queue. @returns how many were removed. */
export async function flushFailedJobs(): Promise<number> {
  let count = 0
  for (const name of Object.values(QUEUES)) {
    try {
      const removed = await getQueue(name).clean(0, 10_000, "failed")
      count += removed.length
    } catch {
      /* queue unreachable — skip */
    }
  }
  return count
}
