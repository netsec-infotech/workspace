import { AuthPanel } from "@/components/auth/auth-panel"
import { MagicLinkVerifyClient } from "@/components/auth/magic-link-verify-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.signing_in") }
}

/** GET /magic-link/{token} — MagicLinkController::verify landing. */
export default async function MagicLinkVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const [{ token }, { t }] = await Promise.all([params, getT()])
  return (
    <AuthPanel title={t("auth.one_moment")} description={t("auth.checking_magic_link")}>
      <MagicLinkVerifyClient token={token} />
    </AuthPanel>
  )
}
