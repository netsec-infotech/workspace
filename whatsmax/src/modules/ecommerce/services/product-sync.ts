import { mapProduct, type CanonicalProduct } from "./normalizer"
import type { Raw } from "./clients/types"

/**
 * One page of the product catalog sync — the I/O-free core of
 * SyncStoreProductsJob::handle. Kept free of Prisma / BullMQ imports so the
 * paging, counting and prune rules are unit-testable; sync.ts wires the real
 * client, persistence and queue in.
 */

export interface ProductSyncDeps {
  fetchProducts(cursor: string | null): Promise<{ products: Raw[]; next: string | null }>
  upsert(product: CanonicalProduct): Promise<unknown>
  /** Chain the next page, carrying the run marker + running count. */
  dispatchNext(cursor: string, runStartedAt: string, seen: number): Promise<unknown>
  /** Delete rows not seen since `runStartedAt`. Returns the number removed. */
  prune(runStartedAt: Date, seen: number): Promise<number>
  markSynced(): Promise<unknown>
  now?(): Date
}

export interface ProductSyncPageResult {
  seen: number
  next: string | null
  completed: boolean
  pruned: number
}

export function floorToSecond(d: Date): Date {
  return new Date(Math.floor(d.getTime() / 1000) * 1000)
}

export function parseRunStartedAt(raw: string | null | undefined): Date | null {
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

export async function runProductSyncPage(
  platform: string,
  cursor: string | null,
  runStartedAt: string | null,
  seenSoFar: number,
  deps: ProductSyncDeps
): Promise<ProductSyncPageResult> {
  // DATETIME columns can be second-precision: floor the run marker so a row
  // stamped in the run's first second is never "older" than the run itself.
  const startedAt = parseRunStartedAt(runStartedAt) ?? floorToSecond((deps.now ?? (() => new Date()))())

  // Throws on a non-2xx page → the job retries and the store is NOT stamped synced.
  const page = await deps.fetchProducts(cursor)
  let seen = seenSoFar

  for (const raw of page.products) {
    const product = mapProduct(platform, raw)
    if (!product || product.external_id === "") continue
    await deps.upsert(product)
    seen++
  }

  if (page.next !== null && page.next !== cursor) {
    await deps.dispatchNext(page.next, startedAt.toISOString(), seen)
    return { seen, next: page.next, completed: false, pruned: 0 }
  }

  // Skipped when the run imported nothing, so an empty-but-200 response (revoked
  // key, WAF interference) can't wipe a healthy catalog.
  const pruned = seen === 0 ? 0 : await deps.prune(startedAt, seen)
  await deps.markSynced()
  return { seen, next: null, completed: true, pruned }
}
