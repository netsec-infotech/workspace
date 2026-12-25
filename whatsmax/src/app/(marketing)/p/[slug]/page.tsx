import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { brandify, getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { cn } from "@/lib/utils"
import { sanitizeHtml } from "@/lib/sanitize-html"

/**
 * Public CMS page rendered by slug — CmsPageController@show: published pages
 * only, 404 otherwise. Pages are seeded/edited with the `:brand` token so
 * their copy follows a rename; it is resolved here, on the way out.
 */
async function getPage(slug: string) {
  try {
    const [page, branding] = await Promise.all([
      prisma.cmsPage.findFirst({ where: { slug, published: true } }),
      getBranding(),
    ])
    if (!page) return null
    const brand = (value: string | null) => (value === null ? null : brandify(value, branding.appName))
    return {
      title: brand(page.title) ?? page.title,
      content: brand(page.content),
      meta_title: brand(page.meta_title),
      meta_description: brand(page.meta_description),
      layout: page.layout,
      updated_at: page.updated_at,
    }
  } catch {
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const page = await getPage(slug)
  if (!page) {
    const { t } = await getT()
    return { title: t("common.not_found") }
  }
  return {
    title: page.meta_title ?? page.title,
    description: page.meta_description ?? undefined,
  }
}

export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [page, { t, locale }] = await Promise.all([getPage(slug), getT()])
  if (!page) notFound()

  // `layout` picks the reading width: legal documents (terms, privacy) are set
  // narrower with their revision date, marketing pages keep the site measure.
  const legal = page.layout === "legal"

  return (
    <article
      data-layout={page.layout}
      className={cn(
        "mx-auto px-4 pt-34 pb-16 sm:pt-38 sm:pb-20 lg:pt-40",
        legal ? "max-w-2xl" : "max-w-3xl"
      )}
    >
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{page.title}</h1>
      {legal && (
        <p className="text-muted-foreground mt-3 text-sm">
          {t("cms.last_updated", {
            date: page.updated_at.toLocaleDateString(locale, {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </p>
      )}
      <div
        className="prose prose-neutral dark:prose-invert text-muted-foreground mt-8 max-w-none leading-relaxed [&_a]:text-brand [&_a]:underline [&_h2]:text-foreground [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-foreground [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:my-1 [&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(page.content) }}
      />
    </article>
  )
}
