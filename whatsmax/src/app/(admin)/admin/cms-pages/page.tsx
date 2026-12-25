import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { CmsPagesClient, type CmsPageRow } from "@/components/admin/content/cms-pages-client"

export const metadata = { title: "CMS pages" }

export default async function AdminCmsPagesPage() {
  await requirePermissionPage("view_settings")
  const rows = await prisma.cmsPage.findMany({ orderBy: { created_at: "desc" } })

  const pages: CmsPageRow[] = rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    content: p.content,
    meta_title: p.meta_title,
    meta_description: p.meta_description,
    published: p.published,
    layout: p.layout,
    updated_at: p.updated_at.toISOString(),
  }))

  return <CmsPagesClient pages={pages} />
}
