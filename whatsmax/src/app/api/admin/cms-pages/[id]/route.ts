import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { cmsPageSchema } from "../route"

type Ctx = { params: Promise<{ id: string }> }

export const PUT = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Cms page")
  const page = await prisma.cmsPage.findUnique({ where: { id } })
  if (!page) throw notFound("Page not found.")

  const data = await parseBody(req, cmsPageSchema)
  const slugClash = await prisma.cmsPage.findFirst({
    where: { slug: data.slug, id: { not: id } },
  })
  if (slugClash) return fail("A page with that slug already exists.", 422)

  const updated = await prisma.cmsPage.update({
    where: { id },
    data: {
      slug: data.slug,
      title: data.title,
      content: data.content ?? null,
      meta_title: data.meta_title ?? null,
      meta_description: data.meta_description ?? null,
      published: data.published,
      layout: data.layout,
    },
  })
  return ok(updated)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Cms page")
  const page = await prisma.cmsPage.findUnique({ where: { id } })
  if (!page) throw notFound("Page not found.")
  await prisma.cmsPage.delete({ where: { id } })
  return noContent()
})
