import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { TaxRatesClient, type TaxRateRow } from "@/components/admin/billing/tax-rates-client"

export const metadata = { title: "Tax rates" }

export default async function AdminTaxRatesPage() {
  await requirePermissionPage("view_plans")

  const taxRates = await prisma.taxRate.findMany({
    orderBy: [{ country: "asc" }, { region: "asc" }],
  })

  const rows: TaxRateRow[] = taxRates.map((t) => ({
    id: t.id,
    name: t.name,
    country: t.country,
    region: t.region,
    percentage: Number(t.percentage),
    inclusive: t.inclusive,
    enabled: t.enabled,
  }))

  return <TaxRatesClient taxRates={rows} />
}
