import type { JobsOptions } from "bullmq"
import { QUEUES, dispatch } from "@/lib/queue"

/**
 * Ecommerce queue job names + typed dispatch helpers. All ecommerce background
 * work runs on the `ecommerce` queue; the handlers are registered in
 * src/workers/handlers/ecommerce.ts.
 */
export const ECOM_JOBS = {
  registerWebhooks: "register-webhooks",
  syncCustomers: "sync-customers",
  syncProducts: "sync-products",
  backfillOrders: "backfill-orders",
  processWebhook: "process-webhook",
  checkAbandonedCart: "check-abandoned-cart",
} as const

/**
 * Retry profile per job — mirrors the Laravel job classes' $tries / $backoff /
 * $timeout. Platform rate limits (HTTP 429) need minutes, not the queue-wide
 * 5 s exponential default, to clear.
 */
export const ECOM_BACKOFF_TYPE = "ecommerce-ladder"
export const ECOM_BACKOFF_SECONDS = [30, 120, 300]

export const ECOM_JOB_PROFILE: Record<string, { tries: number; timeoutMs: number }> = {
  [ECOM_JOBS.registerWebhooks]: { tries: 2, timeoutMs: 60_000 },
  [ECOM_JOBS.syncCustomers]: { tries: 3, timeoutMs: 120_000 },
  // Generous: a page of variable products fans out into batched variation lookups.
  [ECOM_JOBS.syncProducts]: { tries: 3, timeoutMs: 300_000 },
  [ECOM_JOBS.backfillOrders]: { tries: 3, timeoutMs: 120_000 },
  [ECOM_JOBS.processWebhook]: { tries: 3, timeoutMs: 60_000 },
  [ECOM_JOBS.checkAbandonedCart]: { tries: 2, timeoutMs: 60_000 },
}

/** Delay (ms) before the retry that follows failed attempt number `attemptsMade`. */
export function ecommerceBackoffDelay(attemptsMade: number): number {
  const idx = Math.min(Math.max(attemptsMade, 1), ECOM_BACKOFF_SECONDS.length) - 1
  return ECOM_BACKOFF_SECONDS[idx] * 1000
}

/** BullMQ options for an ecommerce job (attempts + the [30,120,300] s ladder). */
export function ecommerceJobOptions(jobName: string, extra: JobsOptions = {}): JobsOptions {
  const profile = ECOM_JOB_PROFILE[jobName]
  return {
    attempts: profile?.tries ?? 3,
    backoff: { type: ECOM_BACKOFF_TYPE },
    ...extra,
  }
}

/** Reject when `work` outlives the job's timeout so a hung platform call frees the worker slot. */
export async function withJobTimeout<T>(jobName: string, work: Promise<T>): Promise<T> {
  const timeoutMs = ECOM_JOB_PROFILE[jobName]?.timeoutMs
  if (!timeoutMs) return work

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`ecommerce job "${jobName}" timed out after ${timeoutMs / 1000}s`)), timeoutMs)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function enqueue(jobName: string, data: Record<string, unknown>, extra: JobsOptions = {}) {
  return dispatch(QUEUES.ecommerce, jobName, data, ecommerceJobOptions(jobName, extra))
}

export function dispatchRegisterWebhooks(storeId: number) {
  return enqueue(ECOM_JOBS.registerWebhooks, { storeId })
}

export function dispatchSyncCustomers(storeId: number, cursor: string | null = null) {
  return enqueue(ECOM_JOBS.syncCustomers, { storeId, cursor })
}

/**
 * One page of the product sync. `runStartedAt` (ISO) + `seen` are carried across
 * the chained pages so the final page can prune rows the run never touched
 * (SyncStoreProductsJob constructor args).
 */
export function dispatchSyncProducts(
  storeId: number,
  cursor: string | null = null,
  runStartedAt: string | null = null,
  seen = 0
) {
  return enqueue(ECOM_JOBS.syncProducts, { storeId, cursor, runStartedAt, seen })
}

export function dispatchBackfillOrders(storeId: number, cursor: string | null = null) {
  return enqueue(ECOM_JOBS.backfillOrders, { storeId, cursor })
}

export function dispatchProcessWebhook(storeId: number, topic: string, payload: Record<string, unknown>) {
  return enqueue(ECOM_JOBS.processWebhook, { storeId, topic, payload })
}

/** Delayed abandoned-cart check (delayMinutes → BullMQ delay in ms). */
export function dispatchCheckAbandonedCart(cartId: number, delayMinutes: number) {
  return enqueue(
    ECOM_JOBS.checkAbandonedCart,
    { cartId },
    { delay: Math.max(0, Math.round(delayMinutes * 60_000)) }
  )
}
