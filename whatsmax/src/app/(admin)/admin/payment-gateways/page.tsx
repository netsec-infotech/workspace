import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { GATEWAYS } from "@/components/admin/config/gateways"
import { describeGateway } from "@/modules/billing/admin-config"
import { PaymentGatewaysClient } from "@/components/admin/config/payment-gateways-client"

export const metadata = { title: "Payment gateways" }

export default async function PaymentGatewaysPage() {
  await requirePermissionPage("view_payment_gateways")

  const configs = await prisma.paymentGatewayConfig.findMany({
    where: { gateway: { in: GATEWAYS.map((g) => g.gateway) } },
  })
  const byGateway = new Map(configs.map((c) => [c.gateway, c]))

  const gateways = GATEWAYS.map((g) => describeGateway(g, byGateway.get(g.gateway)))

  return <PaymentGatewaysClient gateways={gateways} />
}
