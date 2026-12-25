import { QUEUES } from "@/lib/queue"
import { ECOM_JOBS, withJobTimeout } from "@/modules/ecommerce/services/jobs"
import {
  registerStoreWebhooks,
  syncStoreCustomers,
  syncStoreProducts,
  backfillStoreOrders,
} from "@/modules/ecommerce/services/sync"
import { processEcommerceWebhook } from "@/modules/ecommerce/services/webhook-processor"
import { checkAbandonedCart } from "@/modules/ecommerce/services/abandoned-cart"
import { registerFailedHandler, registerHandler, type JobHandler } from "../registry"

/**
 * Ecommerce queue handlers — TS port of the Ecommerce module's queued Jobs.
 * All run on the `ecommerce` queue:
 *  - register-webhooks    → register the store's webhooks with the platform
 *  - sync-customers       → import a page of customers (chains next page)
 *  - sync-products        → import a page of products (chains next page)
 *  - backfill-orders      → import a page of historical orders (chains next page)
 *  - process-webhook      → normalize + persist an inbound webhook, emit events
 *  - check-abandoned-cart → delayed cart.abandoned check for one cart
 *
 * Every job runs under its Laravel `$timeout` (withJobTimeout) and retries on the
 * [30,120,300] s ladder (see services/jobs.ts); the failed() hooks log the final
 * give-up like the Laravel jobs' failed() methods.
 */
function on(jobName: string, handler: JobHandler): void {
  registerHandler(QUEUES.ecommerce, jobName, (data) => withJobTimeout(jobName, handler(data)))
  registerFailedHandler(QUEUES.ecommerce, jobName, async (data, error) => {
    console.error(`[ecommerce] ${jobName}.failed`, {
      store: data?.storeId ?? null,
      cart: data?.cartId ?? null,
      cursor: data?.cursor ?? null,
      topic: data?.topic ?? null,
      error: error.message,
    })
  })
}

export function register(): void {
  on(ECOM_JOBS.registerWebhooks, async (data) => {
    await registerStoreWebhooks(Number(data.storeId))
  })

  on(ECOM_JOBS.syncCustomers, async (data) => {
    await syncStoreCustomers(Number(data.storeId), data.cursor ?? null)
  })

  on(ECOM_JOBS.syncProducts, async (data) => {
    await syncStoreProducts(
      Number(data.storeId),
      data.cursor ?? null,
      data.runStartedAt ?? null,
      Number(data.seen ?? 0)
    )
  })

  on(ECOM_JOBS.backfillOrders, async (data) => {
    await backfillStoreOrders(Number(data.storeId), data.cursor ?? null)
  })

  on(ECOM_JOBS.processWebhook, async (data) => {
    await processEcommerceWebhook(
      Number(data.storeId),
      String(data.topic),
      (data.payload ?? {}) as Record<string, unknown>
    )
  })

  on(ECOM_JOBS.checkAbandonedCart, async (data) => {
    await checkAbandonedCart(Number(data.cartId))
  })
}
