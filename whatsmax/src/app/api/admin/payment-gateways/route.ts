import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { GATEWAYS } from "@/components/admin/config/gateways"
import { describeGateway } from "@/modules/billing/admin-config"

/**
 * GET /api/admin/payment-gateways — list every supported gateway + its config
 * state. Ports PaymentGatewayConfigController@index (`configured` = a secret is
 * stored for the ACTIVE mode).
 */
export const GET = handler(async () => {
  await requirePermission("view_payment_gateways")

  const configs = await prisma.paymentGatewayConfig.findMany({
    where: { gateway: { in: GATEWAYS.map((g) => g.gateway) } },
  })
  const byGateway = new Map(configs.map((c) => [c.gateway, c]))

  return ok({ gateways: GATEWAYS.map((g) => describeGateway(g, byGateway.get(g.gateway))) })
})
