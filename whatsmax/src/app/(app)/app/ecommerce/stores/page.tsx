import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import {
  webhookUrlFor,
  PLATFORMS,
  PLATFORM_LABELS,
  PLATFORM_FIELDS,
  type Platform,
} from "@/modules/ecommerce/services/ecommerce-service"
import { resolveOAuthClient } from "@/modules/integrations/credential-resolver"
import {
  StoresClient,
  type StoreRow,
  type PlatformOption,
  type StoresFlash,
} from "@/components/ecommerce/stores-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ecommerce.title") }
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v
  return s && s.trim() !== "" ? s.slice(0, 500) : null
}

/** OAuth exits redirect here with ?success= / ?error= / ?woo=return (Laravel's flash). */
function readFlash(
  sp: Record<string, string | string[] | undefined>,
  wooReturnHint: string
): StoresFlash | null {
  const error = first(sp.error)
  let success = first(sp.success)
  if (!success && first(sp.woo) === "return") {
    success = wooReturnHint
  }
  return error || success ? { error, success: error ? null : success } : null
}

export default async function EcommerceStoresPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { t } = await getT()
  const flash = readFlash(await searchParams, t("ecommerce.woo_return_hint"))

  // Whether one-click OAuth is available per platform. Woo needs no app
  // credentials; Shopify/BigCommerce require the admin to configure them
  // (StoreController@index `oauth` prop).
  const [shopifyOAuth, bigcommerceOAuth] = await Promise.all([
    resolveOAuthClient("shopify").catch(() => null),
    resolveOAuthClient("bigcommerce").catch(() => null),
  ])
  const oauth = { woocommerce: true, shopify: shopifyOAuth !== null, bigcommerce: bigcommerceOAuth !== null }

  const platforms: PlatformOption[] = PLATFORMS.map((p: Platform) => ({
    platform: p,
    label: PLATFORM_LABELS[p],
    fields: PLATFORM_FIELDS[p],
  }))

  if (!workspaceId) {
    return <StoresClient stores={[]} platforms={platforms} oauth={oauth} flash={flash} />
  }

  const rows = await prisma.ecommerceStore.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { created_at: "asc" },
  })

  const stores: StoreRow[] = rows.map((s) => ({
    id: s.uuid ?? String(s.id),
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

  return <StoresClient stores={stores} platforms={platforms} oauth={oauth} flash={flash} />
}
