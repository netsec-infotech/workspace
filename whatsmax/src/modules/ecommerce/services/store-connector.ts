import { randomUUID } from "crypto"
import type { EcommerceStore, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { encryptJson, decryptJson, randomToken } from "@/lib/crypto"
import { HttpError } from "@/lib/api"
import { env } from "@/lib/env"
import { validateStoreUrl } from "./url-guard"
import { clientForStore } from "./clients/factory"
import {
  dispatchRegisterWebhooks,
  dispatchSyncCustomers,
  dispatchSyncProducts,
} from "./jobs"

/**
 * Finalizes a store connection — used by BOTH the manual credential form and the
 * OAuth callbacks, so they share identical validation, connection-testing,
 * webhook-registration and sync behavior. TS port of Services/StoreConnector.php
 * + Services/StoreConnectionTester.php.
 */

export interface ConnectInput {
  platform: string
  name?: string | null
  domain: string
  credentials: Record<string, string>
}

export interface ConnectResult {
  ok: boolean
  message: string
  store: EcommerceStore
}

/** The inbound webhook URL for a store (mirrors EcommerceStore::webhookUrlFor). */
export function webhookUrlFor(store: { uuid: string | null; platform: string; webhook_secret: string | null }): string {
  const base = env.appUrl.replace(/\/$/, "")
  return `${base}/api/webhooks/ecommerce/${store.platform}/${store.uuid}?token=${store.webhook_secret ?? ""}`
}

export function normalizeDomain(platform: string, domain: string): string {
  domain = domain.trim()

  if (platform === "bigcommerce") {
    // The "domain" holds the store hash. Accept a pasted API path and extract it.
    const m = domain.match(/stores\/([a-z0-9]+)/i)
    if (m) domain = m[1]
    return domain
  }

  if (platform === "shopify") {
    domain = domain.replace(/^https?:\/\//, "")
    return domain.split("/")[0].replace(/\/$/, "")
  }

  // WooCommerce keeps the full store URL (scheme included) for REST calls.
  if (!/^https?:\/\//.test(domain)) domain = `https://${domain}`
  return domain.replace(/\/$/, "")
}

/**
 * Validate + upsert a store, test the connection, then (on success) register
 * webhooks and kick off the customer/product/order sync. Throws HttpError(422)
 * when the store identifier fails the SSRF guard.
 */
export async function connectStore(
  workspaceId: number,
  input: ConnectInput
): Promise<ConnectResult> {
  const domain = normalizeDomain(input.platform, input.domain)

  const error = await validateStoreUrl(input.platform, domain)
  if (error) throw new HttpError(422, error, { errors: { domain: [error] } })

  const existing = await prisma.ecommerceStore.findFirst({
    where: { workspace_id: workspaceId, platform: input.platform, domain },
  })

  // Merge credentials, preserving existing secrets when masked/blank values posted.
  const current = existing ? (decryptJson<Record<string, unknown>>(existing.credentials) ?? {}) : {}
  const merged: Record<string, unknown> = { ...current }
  for (const [k, v] of Object.entries(input.credentials)) {
    if (v === null || v === undefined || v === "" || /^•+/.test(String(v))) continue
    merged[k] = v
  }

  const name = input.name?.trim() || existing?.name || `${ucfirst(input.platform)} Store`
  const webhookSecret = existing?.webhook_secret || randomToken(24)

  let store: EcommerceStore
  if (existing) {
    store = await prisma.ecommerceStore.update({
      where: { id: existing.id },
      data: { name, credentials: encryptJson(merged), webhook_secret: webhookSecret },
    })
  } else {
    store = await prisma.ecommerceStore.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        platform: input.platform,
        name,
        domain,
        credentials: encryptJson(merged),
        webhook_secret: webhookSecret,
        status: "pending",
      } as Prisma.EcommerceStoreUncheckedCreateInput,
    })
  }

  const result = await testStore(store)
  store = result.store

  if (result.ok) {
    const meta = (store.external_meta as Record<string, unknown> | null) ?? {}
    if (!meta.webhooks_registered) {
      await dispatchRegisterWebhooks(store.id)
    }
    await dispatchSyncCustomers(store.id)
    await dispatchSyncProducts(store.id)
  }

  return { ok: result.ok, message: result.message, store }
}

/**
 * Test a store connection and persist the result (last_tested_at, status,
 * external_meta). TS port of StoreConnectionTester::test().
 */
export async function testStore(store: EcommerceStore): Promise<{ ok: boolean; message: string; store: EcommerceStore }> {
  let result: { ok: boolean; message: string; meta?: Record<string, unknown> }
  try {
    result = await clientForStore(store).testConnection()
  } catch (e) {
    result = { ok: false, message: (e as Error).message }
  }

  const meta = { ...((store.external_meta as Record<string, unknown> | null) ?? {}), ...(result.meta ?? {}) }
  const updated = await prisma.ecommerceStore.update({
    where: { id: store.id },
    data: {
      last_tested_at: new Date(),
      last_test_status: result.ok ? "ok" : "fail",
      last_test_message: result.message ?? null,
      status: result.ok ? "connected" : "error",
      external_meta: meta as Prisma.InputJsonValue,
    },
  })

  return { ok: result.ok, message: result.message ?? "", store: updated }
}

/**
 * Disconnect a store. Best-effort: remove the webhooks at the platform first so
 * it stops calling us (and a later reconnect doesn't stack duplicate hooks) —
 * a failure here never blocks the delete. Mirrors StoreController@destroy.
 * Orders/products/carts cascade via the FK relation.
 */
export async function deleteStore(storeId: number): Promise<void> {
  const store = await prisma.ecommerceStore.findUnique({ where: { id: storeId } })
  if (!store) return

  try {
    const result = await clientForStore(store).deregisterWebhooks(webhookUrlFor(store))
    if (!result.ok) {
      console.warn("[ecommerce] webhook.deregister_failed", { store: store.id, message: result.message })
    }
  } catch (e) {
    console.warn("[ecommerce] webhook.deregister_failed", { store: store.id, message: (e as Error).message })
  }

  await prisma.ecommerceStore.delete({ where: { id: store.id } })
}

function ucfirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
