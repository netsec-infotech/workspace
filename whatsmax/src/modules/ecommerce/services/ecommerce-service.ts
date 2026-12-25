import type { EcommerceStore } from "@prisma/client"
import { prisma } from "@/lib/db"
import {
  connectStore as connectStoreReal,
  testStore as testStoreReal,
  deleteStore as deleteStoreReal,
  webhookUrlFor,
  normalizeDomain,
} from "./store-connector"
import {
  dispatchRegisterWebhooks,
  dispatchSyncCustomers,
  dispatchSyncProducts,
} from "./jobs"

/**
 * Ecommerce store management — real store connectors (Shopify / WooCommerce /
 * BigCommerce). Replaces the previous demo-seeding stub: connecting validates
 * credentials against the live platform, registers webhooks and enqueues the
 * customer / product / order sync. See ./store-connector, ./clients/*, ./sync.
 */

export const PLATFORMS = ["shopify", "woocommerce", "bigcommerce"] as const
export type Platform = (typeof PLATFORMS)[number]

export const PLATFORM_LABELS: Record<Platform, string> = {
  shopify: "Shopify",
  woocommerce: "WooCommerce",
  bigcommerce: "BigCommerce",
}

/** Credential fields surfaced in the connect form, per platform. */
export const PLATFORM_FIELDS: Record<
  Platform,
  { key: string; label: string; type: "text" | "password"; required: boolean }[]
> = {
  shopify: [
    { key: "access_token", label: "Admin API Access Token", type: "password", required: true },
    {
      key: "api_secret_key",
      label: "API Secret Key (optional — verifies webhook signatures)",
      type: "password",
      required: false,
    },
  ],
  woocommerce: [
    { key: "consumer_key", label: "Consumer Key", type: "text", required: true },
    { key: "consumer_secret", label: "Consumer Secret", type: "password", required: true },
  ],
  bigcommerce: [
    { key: "access_token", label: "API Access Token", type: "password", required: true },
  ],
}

export interface ConnectStoreInput {
  platform: Platform
  name?: string | null
  domain: string
  credentials: Record<string, string>
}

export { webhookUrlFor, normalizeDomain }

export interface StoreActionResult {
  ok: boolean
  message: string
  store: EcommerceStore
}

/**
 * Connect (or reconnect) a store: validate credentials against the live
 * platform, register webhooks and kick off the sync. Returns the connection-test
 * outcome alongside the store row so the caller can surface "Could not connect:
 * …" (StoreController@store). Throws HttpError(422) if the store identifier
 * fails the SSRF guard.
 */
export async function connectStore(workspaceId: number, input: ConnectStoreInput): Promise<StoreActionResult> {
  return connectStoreReal(workspaceId, input)
}

/** Re-test a store connection against the live platform (StoreController@test). */
export async function testStore(store: EcommerceStore): Promise<StoreActionResult> {
  return testStoreReal(store)
}

/**
 * Trigger a manual re-sync of a connected store: re-register webhooks if needed
 * and re-import customers + products (order backfill chains after customers).
 */
export async function syncStore(store: { id: number }): Promise<void> {
  const full = await prisma.ecommerceStore.findUnique({ where: { id: store.id } })
  if (!full) return

  const meta = (full.external_meta as Record<string, unknown> | null) ?? {}
  if (!meta.webhooks_registered) {
    await dispatchRegisterWebhooks(full.id)
  }
  await dispatchSyncCustomers(full.id)
  await dispatchSyncProducts(full.id)
}

/**
 * Disconnect a store: best-effort webhook removal at the platform, then delete
 * (orders/products/carts cascade via the FK relation).
 */
export async function deleteStore(storeId: number): Promise<void> {
  await deleteStoreReal(storeId)
}
