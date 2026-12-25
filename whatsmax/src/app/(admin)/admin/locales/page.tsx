import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { isShippedLocale } from "@/i18n/config"
import { missingCount } from "@/app/api/admin/translations/_service"
import { LocalesClient } from "@/components/admin/config/locales-client"
import { TranslationEditor } from "@/components/admin/config/translation-editor"

export const metadata = { title: "Locales" }

/** Admin/Locales/Index — LocaleController@index: locales table + translation editor. */
export default async function LocalesPage() {
  await requirePermissionPage("view_languages")

  const locales = await prisma.locale.findMany({
    orderBy: [{ is_default: "desc" }, { sort_order: "asc" }, { code: "asc" }],
  })

  const defaultLocale = locales.find((l) => l.is_default)?.code ?? "en"
  const missing = await Promise.all(locales.map((l) => missingCount(l.code)))

  return (
    <div className="space-y-10">
      <LocalesClient
        locales={locales.map((l, i) => ({
          code: l.code,
          name: l.name,
          native_name: l.native_name,
          flag: l.flag,
          enabled: l.enabled,
          is_default: l.is_default,
          is_rtl: l.is_rtl,
          sort_order: l.sort_order,
          shipped: isShippedLocale(l.code),
          missing: missing[i],
        }))}
      />

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Translations</h2>
          <p className="text-muted-foreground text-sm">
            Edit interface strings per language and auto-translate missing entries. Changes are
            stored as overrides on top of the shipped bundle and go live immediately.
          </p>
        </div>
        <TranslationEditor
          locales={locales.map((l) => ({ code: l.code, name: l.name }))}
          defaultLocale={defaultLocale}
        />
      </section>
    </div>
  )
}
