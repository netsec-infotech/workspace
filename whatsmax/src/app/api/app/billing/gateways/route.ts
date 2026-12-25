import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { listGatewaysForFrontend } from "@/modules/billing/registry"

/**
 * GET /api/app/billing/gateways — the enabled payment gateways (no secrets) for
 * the pricing/checkout gateway selector. Ports BillingGatewayRegistry::listForFrontend.
 */
export const GET = handler(async () => {
  await requireUser()
  const gateways = await listGatewaysForFrontend()
  return ok({ gateways })
})
