import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { CurrenciesClient } from "@/components/admin/config/currencies-client"

export const metadata = { title: "Currencies" }

export default async function CurrenciesPage() {
  await requirePermissionPage("view_currencies")

  const currencies = await prisma.currency.findMany({ orderBy: { code: "asc" } })

  return (
    <CurrenciesClient
      currencies={currencies.map((c) => ({
        code: c.code,
        symbol: c.symbol,
        decimals: c.decimals,
        exchange_rate: Number(c.exchange_rate.toString()),
        is_default: c.is_default,
        enabled: c.enabled,
      }))}
    />
  )
}
