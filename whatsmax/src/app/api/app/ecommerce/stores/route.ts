import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import {
  connectStore,
  webhookUrlFor,
  PLATFORMS,
  PLATFORM_LABELS,
} from "@/modules/ecommerce/services/ecommerce-service"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const stores = await prisma.ecommerceStore.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { created_at: "asc" },
  })
  return ok(
    stores.map((s) => ({
      id: s.uuid,
      platform: s.platform,
      name: s.name,
      domain: s.domain,
      status: s.status,
      last_test_status: s.last_test_status,
      last_test_message: s.last_test_message,
      last_tested_at: s.last_tested_at?.toISOString() ?? null,
      customers_synced_at: s.customers_synced_at?.toISOString() ?? null,
      orders_synced_at: s.orders_synced_at?.toISOString() ?? null,
      products_synced_at: s.products_synced_at?.toISOString() ?? null,
      webhook_url: webhookUrlFor(s),
    }))
  )
})

const createSchema = z.object({
  platform: z.enum(PLATFORMS),
  name: z.string().max(128).optional().nullable(),
  domain: z.string().min(1).max(255),
  credentials: z.record(z.string(), z.string().max(512).nullable().optional()),
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, createSchema)

  // Strip null/empty credential values before encrypting.
  const credentials: Record<string, string> = {}
  for (const [k, v] of Object.entries(data.credentials)) {
    if (v) credentials[k] = v
  }

  const result = await connectStore(workspaceId, {
    platform: data.platform,
    name: data.name,
    domain: data.domain,
    credentials,
  })

  // StoreController@store: the row is kept (status "error") so the merchant can
  // fix the credentials, but the failure must be reported, not a false success.
  if (!result.ok) {
    return fail(`Could not connect: ${result.message}`, 422, { id: result.store.uuid })
  }

  return created({
    id: result.store.uuid,
    message: `${PLATFORM_LABELS[data.platform]} connected. ${result.message}`.trim(),
  })
})
