import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthPanel } from "@/components/auth/auth-panel"
import { MagicLinkForm } from "@/components/auth/magic-link-form"
import { getCurrentUser } from "@/lib/session"
import { getT } from "@/lib/t"
import { magicLinkEnabled } from "@/app/api/auth/magic-link/_settings"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.magic_link_login") }
}
export const dynamic = "force-dynamic"

/** MagicLinkController::show — the request form. */
export default async function MagicLinkPage() {
  if (await getCurrentUser()) redirect("/app")
  if (!(await magicLinkEnabled())) redirect("/login")
  const { t } = await getT()

  return (
    <AuthPanel title={t("auth.magic_link_title")} description={t("auth.magic_link_subtitle")}>
      <MagicLinkForm />
      <div className="text-muted-foreground text-center text-sm">
        <Link href="/login" className="hover:text-foreground">
          {t("auth.back_to_login")}
        </Link>
      </div>
    </AuthPanel>
  )
}
