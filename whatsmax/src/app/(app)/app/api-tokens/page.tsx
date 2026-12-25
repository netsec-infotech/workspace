import { requireUserPage } from "@/lib/session"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { ApiTokensClient, type TokenRow } from "@/components/developer/api-tokens-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("api.tokens_title") }
}

function parseAbilities(raw: string | null): string[] {
  if (!raw) return ["*"]
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v : ["*"]
  } catch {
    return ["*"]
  }
}

export default async function ApiTokensPage() {
  const user = await requireUserPage()

  const tokens = await prisma.personalAccessToken.findMany({
    where: { tokenable_type: TOKENABLE_TYPE, tokenable_id: user.id },
    orderBy: { id: "desc" },
  })

  const rows: TokenRow[] = tokens.map((t) => ({
    id: t.id,
    name: t.name,
    abilities: parseAbilities(t.abilities),
    last_used_at: t.last_used_at?.toISOString() ?? null,
    expires_at: t.expires_at?.toISOString() ?? null,
    created_at: t.created_at.toISOString(),
  }))

  return <ApiTokensClient tokens={rows} baseUrl={`${env.appUrl}/api/v1`} />
}
